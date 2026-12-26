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
import { checkAdvanceAmount, monthlySalaryBasis, isDueInPayrollMonth } from "./salary-advance-rules";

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

export const ADVANCE_MONTH_CLOSED_MESSAGE = "The selected advance deduction month is approved or locked. Choose an open month or reopen the approved run.";
export const ADVANCE_MONTH_REQUIRED_MESSAGE = "Choose the payroll month to deduct it in";
export const ADVANCE_LATER_RUN_MESSAGE = "An advance due in this month is already deducted in a later unlocked payroll run. Cancel that later run and recalculate this month first.";

async function advanceMonthClosed(companyId: string, month: Date, client: DbClient) {
  return Boolean(await client.payrollRun.findFirst({
    where: { companyId, year: month.getUTCFullYear(), month: month.getUTCMonth() + 1, status: { in: ["APPROVED", "LOCKED"] } },
    select: { id: true },
  }));
}

export type CreateAdvanceError = "ADVANCE_MONTH_CLOSED" | "INVALID_AMOUNT" | "ADVANCE_ABOVE_LIMIT" | "EMPLOYEE_NOT_FOUND" | "PAYROLL_BUSY";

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

    if (input.approved && await advanceMonthClosed(input.companyId, input.approved.deductMonth, tx)) {
      return { ok: false as const, code: "ADVANCE_MONTH_CLOSED" as CreateAdvanceError, maxAmount: null };
    }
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
    if (input.decision === "APPROVED") {
      if (!input.deductMonth) throw new Error(ADVANCE_MONTH_REQUIRED_MESSAGE);
      if (await advanceMonthClosed(input.companyId, input.deductMonth, tx)) throw new Error(ADVANCE_MONTH_CLOSED_MESSAGE);
    }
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

type AdvanceRunInput = { companyId: string; payrollRunId: string; year: number; month: number; employeeIds: string[] };

/**
 * Determine due unclaimed advances belonging to this run. An earlier open
 * run with the employee's line (or an empty run awaiting generation) has
 * priority for advances due by that earlier month. A later run must not
 * steal them. Cancelled/closed periods allow the existing overdue catch-up
 * policy. A legacy amount already taken by a later *unlocked* run is an
 * explicit conflict, never silently moved or deducted twice.
 *
 * Generation takes the exclusive company barrier. Recalc holds the shared
 * barrier, so the set of runs and advance decisions is stable during claims.
 */
export async function advanceRunCandidates(input: AdvanceRunInput, client: DbClient = db) {
  if (!input.employeeIds.length) return { eligible: [], misplaced: [] };
  const { companyId, year, month, employeeIds } = input;
  const { end } = monthKeyBounds(year, month);
  const due = { OR: [{ deductMonth: null }, { deductMonth: { lte: end } }] };
  const [unclaimed, earlier, misplaced] = await Promise.all([
    client.salaryAdvance.findMany({
      where: { companyId, employeeId: { in: employeeIds }, status: "APPROVED", deductInPayrollRunId: null, ...due },
      select: { id: true, employeeId: true, deductMonth: true },
    }),
    client.payrollRun.findMany({
      where: { companyId, status: { in: ["DRAFT", "REVIEW"] }, OR: [{ year: { lt: year } }, { year, month: { lt: month } }] },
      select: { year: true, month: true, _count: { select: { lines: true } }, lines: { where: { companyId, employeeId: { in: employeeIds } }, select: { employeeId: true } } },
    }),
    client.salaryAdvance.findMany({
      where: { companyId, employeeId: { in: employeeIds }, status: "DEDUCTED", ...due,
        deductInPayrollRun: { companyId, status: { in: ["DRAFT", "REVIEW", "APPROVED"] }, OR: [{ year: { gt: year } }, { year, month: { gt: month } }] } },
      select: { employeeId: true },
    }),
  ]);
  return {
    eligible: unclaimed.filter(a => !earlier.some(r =>
      isDueInPayrollMonth(a.deductMonth, r.year, r.month) &&
      (r._count.lines === 0 || r.lines.some(line => line.employeeId === a.employeeId))
    )),
    misplaced,
  };
}

/** Claims are conditional and committed with the actual payroll line. */
export async function claimAdvancesForPayrollRun(input: AdvanceRunInput, client: DbClient = db): Promise<number> {
  const { eligible, misplaced } = await advanceRunCandidates(input, client);
  if (misplaced.length) throw new Error(ADVANCE_LATER_RUN_MESSAGE);
  if (!eligible.length) return 0;
  const result = await client.salaryAdvance.updateMany({
    where: { companyId: input.companyId, id: { in: eligible.map(a => a.id) }, status: "APPROVED", deductInPayrollRunId: null },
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
  ADVANCE_MONTH_CLOSED: ADVANCE_MONTH_CLOSED_MESSAGE,
  INVALID_AMOUNT: "Enter an advance amount above zero",
  ADVANCE_ABOVE_LIMIT: "The advance is more than the employee's monthly salary allows",
  EMPLOYEE_NOT_FOUND: "Employee not found",
};
