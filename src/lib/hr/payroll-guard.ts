/**
 * Cooperative payroll-period write barrier.
 *
 * Attendance/leave/OT writers participating in this protocol take the shared
 * lock, and payroll approval/locking takes the exclusive lock. Both are
 * transaction-level; never use a session lock on a pooled database connection.
 * A company-wide key avoids guessing a calendar month when custom period
 * cutoffs overlap. Transactions must acquire it BEFORE the protected reads
 * and use READ COMMITTED (a frozen Serializable snapshot can predate a lock).
 *
 * This is a cooperative barrier, not a database-level constraint: every
 * writer that affects payroll must eventually participate. See the audit notes.
 */
import type { Prisma } from "@prisma/client";
import { hasClosedPayrollRange } from "./payroll-period";

export const PAYROLL_BUSY_MESSAGE = "Payroll is being reviewed or attendance is being saved. Refresh and try again.";

export async function tryPayrollTransitionLock(tx: Prisma.TransactionClient, companyId: string): Promise<boolean> {
  const [row] = await tx.$queryRaw<{ acquired: boolean }[]> ` SELECT pg_try_advisory_xact_lock(hashtextextended(${ "teamlano:payroll:" + companyId }, 0)) AS acquired `;
  return row?.acquired === true;
}
export async function tryPayrollMutationLock(tx: Prisma.TransactionClient, companyId: string): Promise<boolean> {
  const [row] = await tx.$queryRaw<{ acquired: boolean }[]> ` SELECT pg_try_advisory_xact_lock_shared(hashtextextended(${ "teamlano:payroll:" + companyId }, 0)) AS acquired `;
  return row?.acquired === true;
}
export type PayrollWriteBlock = "PAYROLL_BUSY" | "PERIOD_CLOSED";
export async function guardPayrollWrite(tx: Prisma.TransactionClient, companyId: string, start: Date, end: Date): Promise<PayrollWriteBlock | null> {
  if (!await tryPayrollMutationLock(tx, companyId)) return "PAYROLL_BUSY";
  return await hasClosedPayrollRange(companyId, start, end, tx) ? "PERIOD_CLOSED" : null;
}
