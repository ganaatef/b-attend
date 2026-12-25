/**
 * Leave types and balances in the database.
 *
 * New companies get the default leave types when they are provisioned; older
 * companies with no leave types get them lazily the first time leave is used.
 * Balance rows are created on demand per employee, capped type and year, so
 * balance checks always have a row to read. Every helper is idempotent and
 * safe to call concurrently (createMany with skipDuplicates on the unique keys).
 */

import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import {
  defaultLeaveTypeRows,
  initialLeaveBalance,
  leaveBalanceDelta,
  leaveFitsBalance,
  yearDayKeyRange,
  type LeaveTransition,
} from "./leave-rules";

type DbClient = PrismaClient | Prisma.TransactionClient;

/** Transaction-scoped employee lock shared by all leave mutations. Acquire before reading requests or balances. */
export async function lockEmployeeLeave(tx: Prisma.TransactionClient, companyId: string, employeeId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`leave:${companyId}:${employeeId}`}))`;
}

/** Creates the default leave types for a company that has none. Returns how many were created. */
export async function ensureDefaultLeaveTypes(companyId: string, client: DbClient = db): Promise<number> {
  const existing = await client.leaveType.count({ where: { companyId } });
  if (existing > 0) return 0;
  const result = await client.leaveType.createMany({ data: defaultLeaveTypeRows(companyId), skipDuplicates: true });
  return result.count;
}

/**
 * Makes sure each employee has a balance row for every active leave type with
 * a yearly allowance, for `year`. Existing rows are left untouched; new rows
 * count the requests that already exist for that year. Returns rows created.
 */
export async function ensureLeaveBalances(
  companyId: string,
  employeeIds: string | string[],
  year: number,
  client: DbClient = db,
): Promise<number> {
  const ids = [...new Set(Array.isArray(employeeIds) ? employeeIds : [employeeIds])];
  if (ids.length === 0) return 0;

  const types = await client.leaveType.findMany({
    where: { companyId, active: true, annualAllowanceDays: { gt: 0 } },
    select: { id: true, annualAllowanceDays: true },
  });
  if (types.length === 0) return 0;
  const typeIds = types.map((type) => type.id);

  const existing = await client.leaveBalance.findMany({
    where: { companyId, year, employeeId: { in: ids }, leaveTypeId: { in: typeIds } },
    select: { employeeId: true, leaveTypeId: true },
  });
  const have = new Set(existing.map((row) => `${row.employeeId}:${row.leaveTypeId}`));
  const missing = ids.flatMap((employeeId) =>
    types.filter((type) => !have.has(`${employeeId}:${type.id}`)).map((type) => ({ employeeId, type })),
  );
  if (missing.length === 0) return 0;

  const usage = await client.leaveRequest.groupBy({
    by: ["employeeId", "leaveTypeId", "status"],
    where: {
      companyId,
      employeeId: { in: [...new Set(missing.map((m) => m.employeeId))] },
      leaveTypeId: { in: typeIds },
      status: { in: ["PENDING", "APPROVED"] },
      startDate: yearDayKeyRange(year),
    },
    _sum: { daysCount: true },
  });
  const daysFor = (employeeId: string, leaveTypeId: string, status: "PENDING" | "APPROVED") =>
    usage.find((u) => u.employeeId === employeeId && u.leaveTypeId === leaveTypeId && u.status === status)?._sum.daysCount ?? 0;

  const result = await client.leaveBalance.createMany({
    data: missing.map(({ employeeId, type }) => ({
      companyId,
      employeeId,
      leaveTypeId: type.id,
      year,
      ...initialLeaveBalance(type.annualAllowanceDays, daysFor(employeeId, type.id, "APPROVED"), daysFor(employeeId, type.id, "PENDING")),
    })),
    skipDuplicates: true,
  });
  return result.count;
}

/** ensureLeaveBalances for every active employee of a company. */
export async function ensureCompanyLeaveBalances(companyId: string, year: number, client: DbClient = db): Promise<number> {
  const employees = await client.employee.findMany({
    where: { companyId, deletedAt: null, status: "ACTIVE" },
    select: { id: true },
  });
  return ensureLeaveBalances(companyId, employees.map((e) => e.id), year, client);
}

export interface LeaveBalanceTarget {
  companyId: string;
  employeeId: string;
  leaveTypeId: string;
  year: number;
}

/** True when the company's active leave policy allows balances to go below zero. */
export async function allowsNegativeLeaveBalance(companyId: string, client: DbClient = db): Promise<boolean> {
  const policy = await client.leavePolicy.findFirst({
    where: { companyId, active: true },
    select: { allowNegativeBalance: true },
    orderBy: { createdAt: "asc" },
  });
  return policy?.allowNegativeBalance ?? false;
}

/**
 * Ensures the balance row exists, then checks that the transition fits it.
 * Uncapped leave types (no balance row) always fit.
 */
export async function checkLeaveBalance(
  target: LeaveBalanceTarget,
  transition: LeaveTransition,
  days: number,
  client: DbClient = db,
): Promise<{ ok: true } | { ok: false; available: number }> {
  await ensureLeaveBalances(target.companyId, target.employeeId, target.year, client);
  const balance = await client.leaveBalance.findUnique({
    where: { companyId_employeeId_leaveTypeId_year: target },
    select: { remaining: true, pending: true },
  });
  if (leaveFitsBalance(balance, transition, days, await allowsNegativeLeaveBalance(target.companyId, client))) {
    return { ok: true };
  }
  return { ok: false, available: balance ? (transition === "approve" ? balance.remaining : balance.remaining - balance.pending) : 0 };
}

/** Moves the balance for a transition. A type with no balance row (uncapped) is left alone. */
export async function applyLeaveBalanceChange(
  target: LeaveBalanceTarget,
  transition: LeaveTransition,
  days: number,
  client: DbClient = db,
): Promise<void> {
  const delta = leaveBalanceDelta(transition, days);
  await client.leaveBalance.updateMany({
    where: target,
    data: {
      pending: { increment: delta.pending },
      used: { increment: delta.used },
      remaining: { increment: delta.remaining },
    },
  });
}
