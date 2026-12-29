/**
 * Penalty cases: a manager records a violation, the employee answers it, HR
 * decides. Nothing reaches payroll until HR approves and picks an open payroll
 * run; it then becomes an ordinary approved PENALTY adjustment on that run.
 */
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { employeeLoginUserIds } from "@/lib/attendance/overtime-requests";
import { canApproveAttendanceFor } from "@/lib/attendance/attendance-authz";
import { notifyRequestCreated, notifyRequestDecided } from "@/lib/notifications/request-events";
import { notifyUsers } from "@/lib/notifications/push";
import { addDaysYmd, dayKeyFromYmd, isYmd, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { dayPayFor } from "./attendance-rules";
import { tryPayrollTransitionLock } from "./payroll-guard";
import { AdjustmentRecalculationError, linkedAdjustmentLine, recalculateAdjustmentLine } from "./payroll-adjustments";
import { MAX_PENALTY_DAYS, REPEAT_WINDOW_DAYS, penaltyLabel, stepFor } from "./penalty-policy";

export type PenaltyActor = { companyId: string; userId: string; role: string; email: string };
export type PenaltyError =
  | "NOT_FOUND" | "OUT_OF_SCOPE" | "OWN_REQUEST" | "INVALID_DATE" | "TITLE_REQUIRED" | "DAYS_INVALID"
  | "NOT_PENDING" | "STATEMENT_REQUIRED" | "MONTH_CAP" | "REASON_REQUIRED" | "RUN_NOT_OPEN" | "NO_SALARY" | "ALREADY_LINKED"
  | "PAYROLL_BUSY" | "LINE_MISSING" | "RECALC_FAILED" | "STATEMENT_CHANGED";
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: PenaltyError };

/** How far back a violation may be recorded. */
export const PENALTY_MAX_AGE_DAYS = 30;
/** An investigation may take three months, on a violation found late. */
const INVESTIGATED_MAX_AGE_DAYS = 365;

async function penaltyTarget(actor: PenaltyActor, employeeId: string) {
  const employee = await db.employee.findFirst({
    where: { id: employeeId, companyId: actor.companyId, deletedAt: null },
    select: { id: true, userId: true, branchId: true, departmentId: true, divisionId: true, fullName: true, arabicName: true },
  });
  if (!employee) return { ok: false as const, error: "NOT_FOUND" as const };
  if ((await employeeLoginUserIds(actor.companyId, employee.id, employee.userId)).includes(actor.userId)) return { ok: false as const, error: "OWN_REQUEST" as const };
  if (!(await canApproveAttendanceFor({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, employee }))) return { ok: false as const, error: "OUT_OF_SCOPE" as const };
  return { ok: true as const, employee };
}

/** Which time this is, counting approved cases of the same violation in the year before. */
export async function nextOccurrence(companyId: string, employeeId: string, policyItemId: string, ymd: string): Promise<number> {
  const before = await db.penaltyCase.count({
    where: { companyId, employeeId, policyItemId, status: "APPROVED", occurredOn: { gte: dayKeyFromYmd(addDaysYmd(ymd, -REPEAT_WINDOW_DAYS)), lte: dayKeyFromYmd(ymd) } },
  });
  return before + 1;
}

export async function createPenaltyCase(actor: PenaltyActor, input: { employeeId: string; policyItemId?: string | null; title?: string | null; days?: number | null; details?: string | null; ymd: string; fromInvestigation?: boolean }): Promise<Result<{ id: string; days: number; occurrence: number }>> {
  const target = await penaltyTarget(actor, input.employeeId);
  if (!target.ok) return target;
  const today = tenantToday(await getCompanyTimeZone(actor.companyId)).ymd;
  if (!isYmd(input.ymd) || input.ymd > today || input.ymd < addDaysYmd(today, -(input.fromInvestigation ? INVESTIGATED_MAX_AGE_DAYS : PENALTY_MAX_AGE_DAYS))) return { ok: false, error: "INVALID_DATE" };

  let title = input.title?.trim().slice(0, 160) ?? "";
  let days = input.days ?? 0;
  let occurrence = 1;
  if (input.policyItemId) {
    const item = await db.penaltyPolicyItem.findFirst({ where: { id: input.policyItemId, companyId: actor.companyId } });
    if (!item) return { ok: false, error: "NOT_FOUND" };
    // The policy sets the penalty, not the manager.
    title = item.title;
    occurrence = await nextOccurrence(actor.companyId, input.employeeId, item.id, input.ymd);
    days = stepFor(item.steps, occurrence);
  }
  if (title.length < 3) return { ok: false, error: "TITLE_REQUIRED" };
  if (!Number.isFinite(days) || days < 0 || days > MAX_PENALTY_DAYS) return { ok: false, error: "DAYS_INVALID" };

  const created = await db.penaltyCase.create({
    data: { companyId: actor.companyId, employeeId: input.employeeId, policyItemId: input.policyItemId || null, title, details: input.details?.trim().slice(0, 1000) || null, occurredOn: dayKeyFromYmd(input.ymd), occurrence, days, requestedById: actor.userId },
    select: { id: true },
  });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "PENALTY_CASE_CREATED", entityType: "PenaltyCase", entityId: created.id, afterData: { employeeId: input.employeeId, title, days, occurrence, date: input.ymd } });
  await notifyRequestCreated({ companyId: actor.companyId, employeeId: input.employeeId, kind: "PENALTY", facts: { date: input.ymd, title, days }, exclude: actor.userId });
  if (input.fromInvestigation) return { ok: true, id: created.id, days, occurrence };
  // The employee is told in writing and asked for their side before any decision.
  const logins = await employeeLoginUserIds(actor.companyId, target.employee.id, target.employee.userId);
  await notifyUsers(logins.map((userId) => ({ companyId: actor.companyId, userId, eventType: "PENALTY_STATEMENT_ASKED", title, body: JSON.stringify({ date: input.ymd }), link: "/my-warnings" }))).catch(() => undefined);
  return { ok: true, id: created.id, days, occurrence };
}

/** The employee's own account of what happened (once, while undecided). */
export async function submitPenaltyStatement(input: { companyId: string; employeeId: string; caseId: string; statement: string; userId: string; email: string }): Promise<Result> {
  const statement = input.statement.trim().slice(0, 2000);
  if (statement.length < 3) return { ok: false, error: "STATEMENT_REQUIRED" };
  const updated = await db.penaltyCase.updateMany({ where: { id: input.caseId, companyId: input.companyId, employeeId: input.employeeId, status: "PENDING" }, data: { employeeStatement: statement, statementAt: new Date() } });
  if (updated.count !== 1) return { ok: false, error: "NOT_PENDING" };
  await logTenantEvent({ companyId: input.companyId, actorId: input.userId, actorEmail: input.email, action: "PENALTY_STATEMENT_GIVEN", entityType: "PenaltyCase", entityId: input.caseId });
  return { ok: true };
}

/** Approved penalty days already in the violation's month. */
export async function approvedDaysInMonth(companyId: string, employeeId: string, occurredOn: Date, client: Pick<Prisma.TransactionClient, "penaltyCase"> = db): Promise<number> {
  const start = new Date(Date.UTC(occurredOn.getUTCFullYear(), occurredOn.getUTCMonth(), 1));
  const end = new Date(Date.UTC(occurredOn.getUTCFullYear(), occurredOn.getUTCMonth() + 1, 1));
  const sum = await client.penaltyCase.aggregate({ where: { companyId, employeeId, status: "APPROVED", occurredOn: { gte: start, lt: end } }, _sum: { days: true } });
  return sum._sum.days ?? 0;
}

async function isHr(actor: PenaltyActor) {
  return (await evaluatePermission({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "payroll.manage" })).allowed;
}

/**
 * HR's decision. Approving needs the employee's statement (theirs from the
 * app, or taken down by HR) and stays within five days a month. It always
 * leaves a written warning in the employee's file.
 */
export async function decidePenaltyCase(actor: PenaltyActor, input: { caseId: string; approve: boolean; notes?: string | null; statement?: string | null }): Promise<Result> {
  if (!(await isHr(actor))) return { ok: false, error: "OUT_OF_SCOPE" };
  const notes = input.notes?.trim().slice(0, 1000) || null;
  const done = await db.$transaction(async (tx) => {
    // Approval changes the automatic payroll penalty cap. Serialize competing
    // decisions and payroll calculation/transition before reading the cap.
    if (!await tryPayrollTransitionLock(tx, actor.companyId)) return { ok: false as const, error: "PAYROLL_BUSY" as const };
    const row = await tx.penaltyCase.findFirst({ where: { id: input.caseId, companyId: actor.companyId }, include: { employee: { select: { id: true, userId: true, branchId: true } } } });
    if (!row) return { ok: false as const, error: "NOT_FOUND" as const };
    if (row.status !== "PENDING") return { ok: false as const, error: "NOT_PENDING" as const };
    const linkedSelf = await tx.user.findFirst({ where: { companyId: actor.companyId, employeeId: row.employeeId, id: actor.userId }, select: { id: true } });
    if (row.employee.userId === actor.userId || linkedSelf) return { ok: false as const, error: "OWN_REQUEST" as const };
    if (!input.approve && (notes?.length ?? 0) < 3) return { ok: false as const, error: "REASON_REQUIRED" as const };
    const statement = row.employeeStatement ?? (input.statement?.trim().slice(0, 2000) || null);
    if (input.approve) {
      if (!statement || statement.length < 3) return { ok: false as const, error: "STATEMENT_REQUIRED" as const };
      if ((await approvedDaysInMonth(actor.companyId, row.employeeId, row.occurredOn, tx)) + row.days > MAX_PENALTY_DAYS) return { ok: false as const, error: "MONTH_CAP" as const };
    }
    // The employee can submit a statement outside the payroll barrier. Do not
    // overwrite a statement that appeared or changed after the decision read.
    const updated = await tx.penaltyCase.updateMany({
      where: { id: row.id, companyId: actor.companyId, status: "PENDING", employeeStatement: row.employeeStatement, statementAt: row.statementAt },
      data: { status: input.approve ? "APPROVED" : "REJECTED", decidedById: actor.userId, decidedAt: new Date(), decisionNotes: notes, ...(statement && !row.employeeStatement ? { employeeStatement: statement, statementAt: new Date() } : {}) },
    });
    if (updated.count !== 1) {
      const current = await tx.penaltyCase.findFirst({ where: { id: row.id, companyId: actor.companyId }, select: { status: true } });
      return { ok: false as const, error: current?.status === "PENDING" ? "STATEMENT_CHANGED" as const : "NOT_PENDING" as const };
    }
    if (input.approve) {
      const warning = await tx.employeeWarning.create({
        data: { companyId: actor.companyId, employeeId: row.employeeId, branchId: row.employee.branchId, type: "POLICY", severity: row.days >= 2 ? "HIGH" : row.days > 0 ? "MEDIUM" : "LOW", date: row.occurredOn, reason: row.title, actionTaken: penaltyLabel(row.days), notes: row.details, issuedById: actor.userId },
        select: { id: true },
      });
      await tx.penaltyCase.update({ where: { id: row.id }, data: { warningId: warning.id } });
    }
    return { ok: true as const, row };
  }, { isolationLevel: "ReadCommitted" });
  if (!done.ok) return done;
  const row = done.row;
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: input.approve ? "PENALTY_CASE_APPROVED" : "PENALTY_CASE_REJECTED", entityType: "PenaltyCase", entityId: row.id, reason: notes ?? undefined, afterData: { days: row.days } });
  await notifyRequestDecided({ companyId: actor.companyId, employeeId: row.employeeId, kind: "PENALTY", approved: input.approve, facts: { date: ymdFromDayKey(row.occurredOn), title: row.title, days: row.days, notes } });
  return { ok: true };
}

/** Puts an approved penalty on an open payroll run, as an approved adjustment. */
export async function deductPenaltyInRun(actor: PenaltyActor, caseId: string, payrollRunId: string): Promise<Result<{ amount: number }>> {
  if (!(await isHr(actor))) return { ok: false, error: "OUT_OF_SCOPE" };
  let result;
  try {
    result = await db.$transaction(async tx => {
      if (!await tryPayrollTransitionLock(tx, actor.companyId)) return { ok: false as const, error: "PAYROLL_BUSY" as const };
      const row = await tx.penaltyCase.findFirst({ where: { id: caseId, companyId: actor.companyId, status: "APPROVED", days: { gt: 0 } } });
      if (!row) return { ok: false as const, error: "NOT_FOUND" as const };
      if (row.adjustmentId) return { ok: false as const, error: "ALREADY_LINKED" as const };
      const run = await tx.payrollRun.findFirst({ where: { id: payrollRunId, companyId: actor.companyId, status: { in: ["DRAFT", "REVIEW"] } }, select: { id: true, status: true } });
      if (!run) return { ok: false as const, error: "RUN_NOT_OPEN" as const };
      const profile = await tx.payrollProfile.findFirst({ where: { companyId: actor.companyId, employeeId: row.employeeId, active: true } });
      const amount = profile ? Math.round(row.days * dayPayFor(profile)) : 0;
      if (amount <= 0) return { ok: false as const, error: "NO_SALARY" as const };
      const line = await linkedAdjustmentLine(tx, actor.companyId, run, row.employeeId);
      if (!line.ok) return { ok: false as const, error: "LINE_MISSING" as const };
      const claimed = await tx.penaltyCase.updateMany({ where: { id: row.id, companyId: actor.companyId, adjustmentId: null }, data: { adjustmentId: `claim:${row.id}` } });
      if (claimed.count !== 1) return { ok: false as const, error: "ALREADY_LINKED" as const };
      const adjustment = await tx.payrollAdjustment.create({
        data: { companyId: actor.companyId, employeeId: row.employeeId, payrollRunId: run.id, type: "PENALTY", amount, reason: `${row.title} (${penaltyLabel(row.days)})`, createdById: row.requestedById, approvedById: actor.userId, status: "APPROVED" },
        select: { id: true },
      });
      await tx.penaltyCase.update({ where: { id: row.id }, data: { adjustmentId: adjustment.id } });
      await recalculateAdjustmentLine(tx, actor.companyId, line.lineId);
      return { ok: true as const, amount };
    }, { isolationLevel: "ReadCommitted", timeout: 60_000 });
  } catch (error) {
    if (!(error instanceof AdjustmentRecalculationError)) console.error("[payroll] penalty recalculation failed", error);
    return { ok: false, error: "RECALC_FAILED" };
  }
  if (!result.ok) return result;
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "PENALTY_CASE_DEDUCTED", entityType: "PenaltyCase", entityId: caseId, afterData: { payrollRunId, amount: result.amount } });
  return { ok: true, amount: result.amount };
}
