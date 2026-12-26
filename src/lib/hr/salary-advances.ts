/**
 * Salary advances (سلفة) in the database: requests, decisions, and the link
 * to the payroll run that deducts them. Callers check permissions and plan
 * features, and write audit entries.
 */

import type { Prisma, PrismaClient, SalaryAdvanceStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { notifyRequestCreated, notifyRequestDecided } from "@/lib/notifications/request-events";
import { monthKeyBounds } from "@/lib/time/tenant-time";
import { PAYROLL_BUSY_MESSAGE, tryPayrollTransitionLock } from "./payroll-guard";
import { checkAdvanceAmount, monthlySalaryBasis } from "./salary-advance-rules";

type DbClient = PrismaClient | Prisma.TransactionClient;

/** Statuses that still count against an employee's advance limit. */
export const OUTSTANDING_ADVANCE_STATUSES: SalaryAdvanceStatus[] = ["PENDING", "APPROVED"];

/** The employee's monthly salary limit and what is already outstanding. */
export async function advanceAllowance(companyId: string, employeeId: string, client: DbClient = db) {
  const [profile, outstanding] = await Promise.all([
    client.payrollProfile.findFirst({
      where: { companyId, employeeId, active: true },
      select: { active: true, salaryType: true, baseSalary: true, dailyRate: true, hourlyRate: true, currency: true },
    }),
    client.salaryAdvance.aggregate({
      where: { companyId, employeeId, status: { in: OUTSTANDING_ADVANCE_STATUSES } },
      _sum: { amount: true },
    }),
  ]);
  const monthlySalary = monthlySalaryBasis(profile);
  const outstandingTotal = outstanding._sum.amount ?? 0;
  return {
    monthlySalary,
    outstanding: outstandingTotal,
    maxAmount: monthlySalary === null ? null : Math.max(0, monthlySalary - outstandingTotal),
    currency: profile?.currency ?? "EGP",
  };
}

export type CreateAdvanceError = "INVALID_AMOUNT" | "ADVANCE_ABOVE_LIMIT" | "EMPLOYEE_NOT_FOUND" | "PAYROLL_BUSY";

export interface CreateAdvanceInput {
  companyId: string;
  employeeId: string;
  amount: number;
  reason?: string | null;
  requestedById: string | null;
  /** HR recording an advance already given: approved at once. */
  approved?: { decidedById: string; deductMonth: Date; decisionNote?: string | null };
}

export async function createSalaryAdvance(input: CreateAdvanceInput) {
  const result = await db.$transaction(async tx => {
    if (!await tryPayrollTransitionLock(tx, input.companyId)) return { ok: false as const, code: "PAYROLL_BUSY" as CreateAdvanceError, maxAmount: null };
    const employee = await tx.employee.findFirst({
      where: { id: input.employeeId, companyId: input.companyId, deletedAt: null },
      select: { id: true },
    });
    if (!employee) return { ok: false as const, code: "EMPLOYEE_NOT_FOUND" as CreateAdvanceError, maxAmount: null };

    const allowance = await advanceAllowance(input.companyId, input.employeeId, tx);
    const check = checkAdvanceAmount(input.amount, allowance.monthlySalary, allowance.outstanding);
    if (!check.ok) return { ok: false as const, code: check.code as CreateAdvanceError, maxAmount: check.maxAmount };

    const advance = await tx.salaryAdvance.create({
      data: {
        companyId: input.companyId,
        employeeId: input.employeeId,
        amount: input.amount,
        currency: allowance.currency,
        reason: input.reason?.trim() || null,
        requestedById: input.requestedById,
        ...(input.approved
          ? {
              status: "APPROVED" as const,
              decidedById: input.approved.decidedById,
              decidedAt: new Date(),
              decisionNote: input.approved.decisionNote?.trim() || null,
              deductMonth: input.approved.deductMonth,
            }
          : { status: "PENDING" as const }),
      },
    });
    return { ok: true as const, advance };
  }, { isolationLevel: "ReadCommitted" });
  // Send only after commit; never hold the company barrier over notification I/O.
  if (result.ok && result.advance.status === "PENDING") {
    await notifyRequestCreated({ companyId: input.companyId, employeeId: input.employeeId, kind: "ADVANCE", facts: { amount: result.advance.amount }, exclude: input.requestedById });
  }
  return result;
}

/** Moves a pending advance to approved or rejected. False when it was not pending. */
export async function decideSalaryAdvance(input: {
  companyId: string;
  advanceId: string;
  decision: "APPROVED" | "REJECTED";
  decidedById: string;
  decisionNote?: string | null;
  deductMonth?: Date | null;
}): Promise<boolean> {
  const result = await db.$transaction(async tx => {
    if (!await tryPayrollTransitionLock(tx, input.companyId)) throw new Error(PAYROLL_BUSY_MESSAGE);
    return tx.salaryAdvance.updateMany({
      where: { id: input.advanceId, companyId: input.companyId, status: "PENDING" },
      data: {
        status: input.decision,
        decidedById: input.decidedById,
        decidedAt: new Date(),
        decisionNote: input.decisionNote?.trim() || null,
        deductMonth: input.decision === "APPROVED" ? input.deductMonth ?? null : null,
      },
    });
  }, { isolationLevel: "ReadCommitted" });
  if (result.count === 1) {
    const advance = await db.salaryAdvance.findFirst({ where: { id: input.advanceId, companyId: input.companyId }, select: { employeeId: true, amount: true } });
    if (advance) await notifyRequestDecided({ companyId: input.companyId, employeeId: advance.employeeId, kind: "ADVANCE", approved: input.decision === "APPROVED", facts: { amount: advance.amount, notes: input.decisionNote?.trim() || null } });
  }
  return result.count === 1;
}

/** Cancels an advance that no payroll run has deducted yet. */
export async function cancelSalaryAdvance(input: { companyId: string; advanceId: string; decidedById: string; decisionNote?: string | null }): Promise<boolean> {
  const result = await db.$transaction(async tx => {
    if (!await tryPayrollTransitionLock(tx, input.companyId)) throw new Error(PAYROLL_BUSY_MESSAGE);
    return tx.salaryAdvance.updateMany({
      where: { id: input.advanceId, companyId: input.companyId, status: { in: OUTSTANDING_ADVANCE_STATUSES } },
      data: { status: "CANCELLED", decidedById: input.decidedById, decidedAt: new Date(), decisionNote: input.decisionNote?.trim() || null },
    });
  }, { isolationLevel: "ReadCommitted" });
  return result.count === 1;
}

/**
 * Attaches to a new payroll run every approved advance due by its month
 * (deduct month in or before the run's month) for the given employees, and
 * marks them DEDUCTED. Returns how many were attached.
 */
export async function claimAdvancesForPayrollRun(
  input: { companyId: string; payrollRunId: string; year: number; month: number; employeeIds: string[] },
  client: DbClient = db,
): Promise<number> {
  if (input.employeeIds.length === 0) return 0;
  const { end } = monthKeyBounds(input.year, input.month);
  const result = await client.salaryAdvance.updateMany({
    where: {
      companyId: input.companyId,
      status: "APPROVED",
      deductInPayrollRunId: null,
      employeeId: { in: input.employeeIds },
      OR: [{ deductMonth: null }, { deductMonth: { lte: end } }],
    },
    data: { status: "DEDUCTED", deductInPayrollRunId: input.payrollRunId },
  });
  return result.count;
}

/** When a run is cancelled, its advances go back to approved so the next run deducts them. */
export async function releaseAdvancesFromPayrollRun(companyId: string, payrollRunId: string, client: DbClient = db): Promise<number> {
  const result = await client.salaryAdvance.updateMany({
    where: { companyId, deductInPayrollRunId: payrollRunId, status: "DEDUCTED" },
    data: { status: "APPROVED", deductInPayrollRunId: null },
  });
  return result.count;
}

/** English messages for advance errors (translated in src/lib/server-errors.ts). */
export const ADVANCE_ERROR_MESSAGES: Record<CreateAdvanceError, string> = {
  PAYROLL_BUSY: PAYROLL_BUSY_MESSAGE,
  INVALID_AMOUNT: "Enter an advance amount above zero",
  ADVANCE_ABOVE_LIMIT: "The advance is more than the employee's monthly salary allows",
  EMPLOYEE_NOT_FOUND: "Employee not found",
};
