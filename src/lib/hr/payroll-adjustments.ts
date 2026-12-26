/** The caller holds the exclusive company payroll barrier. */
import type { Prisma } from "@prisma/client";
import { recalculateSingleLineInTransaction } from "./payroll";

export const ADJUSTMENT_LINE_MISSING = "This employee has no payroll line in this run. Correct the run before approving the adjustment.";
export const ADJUSTMENT_RECALC_FAILED = "The payroll line could not be recalculated. Nothing was saved. Refresh and try again.";
export const FINANCIAL_INPUT_CHANGED = "Payroll adjustments or claimed advances changed after calculation. Recalculate before approving or locking.";

export async function linkedAdjustmentLine(
  tx: Prisma.TransactionClient, companyId: string, run: { id: string; status: string }, employeeId: string,
): Promise<{ ok: true; lineId: string | null } | { ok: false; error: string }> {
  const line = await tx.payrollRunLine.findFirst({ where: { companyId, payrollRunId: run.id, employeeId }, select: { id: true } });
  if (line) {
    const profile = await tx.payrollProfile.findFirst({ where: { companyId, employeeId, active: true }, select: { id: true } });
    if (!profile) return { ok: false, error: ADJUSTMENT_LINE_MISSING };
    return { ok: true, lineId: line.id };
  }
  // A genuinely empty draft may receive adjustments before line generation.
  if (run.status === "DRAFT" && await tx.payrollRunLine.count({ where: { companyId, payrollRunId: run.id } }) === 0) return { ok: true, lineId: null };
  return { ok: false, error: ADJUSTMENT_LINE_MISSING };
}

export class AdjustmentRecalculationError extends Error {
  constructor() { super(ADJUSTMENT_RECALC_FAILED); }
}

export async function recalculateAdjustmentLine(tx: Prisma.TransactionClient, companyId: string, lineId: string | null): Promise<void> {
  if (!lineId) return;
  const calculated = await recalculateSingleLineInTransaction(lineId, companyId, tx);
  if (!calculated.ok) throw new AdjustmentRecalculationError();
}
