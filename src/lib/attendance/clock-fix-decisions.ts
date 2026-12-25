/**
 * Requests to fix a missing punch ("I forgot to clock out", manual clock-in /
 * clock-out). Approving one adds the punch at the requested time and
 * recalculates the day. Shared by the website's approvals and the manager
 * screens of the staff app, so both apply the same rules.
 */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { recalculateAttendanceDay } from "./engine";
import { manualPunchInstant } from "./clock-rules";
import { employeeLoginUserIds, syncAutoOvertimeRequest } from "./overtime-requests";
import { getManagedBranchIds } from "@/lib/hr/permissions";
import { normalizeDayKey, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { hasClosedPayrollRange } from "@/lib/hr/payroll-period";
import { notifyUsers } from "@/lib/notifications/push";

export const CLOCK_FIX_TYPES = ["MANUAL_CLOCK_IN", "MANUAL_CLOCK_OUT", "MISSING_CLOCK_OUT"] as const;

/**
 * The punch a clock-fix request asks for, and the time an overnight clock-out
 * is judged against. The approval page shows this same instant, so what the
 * manager reads is what approving records.
 */
export async function resolveClockFix(params: {
  companyId: string;
  request: { type: string; employeeId: string; date: Date | null; requestedData: string | null };
  timeZone: string;
}, client: Prisma.TransactionClient | typeof db = db) {
  const { companyId, request: req, timeZone } = params;
  const type = req.type === "MANUAL_CLOCK_IN" ? "CLOCK_IN" as const : "CLOCK_OUT" as const;
  const dayStart = req.date && Number.isFinite(req.date.getTime()) ? normalizeDayKey(req.date) : null;
  let raw: unknown = null;
  try { raw = JSON.parse(req.requestedData ?? "null"); } catch { /* malformed legacy request */ }
  const data = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const candidate = type === "CLOCK_IN" ? data.clockIn : data.clockOut;
  const hm = typeof candidate === "string" && /^([01]?\d|2[0-3]):[0-5]\d$/.test(candidate) ? candidate : null;
  if (!dayStart) return { type, at: null, hm, clockIn: null, dayStart, scheduleId: null, actualClockOut: null };
  const where = { companyId_employeeId_date: { companyId, employeeId: req.employeeId, date: dayStart } };
  const [schedule, day] = await Promise.all([
    client.schedule.findUnique({ where, select: { id: true, expectedStart: true } }),
    client.attendanceDay.findUnique({ where, select: { actualClockIn: true, actualClockOut: true } }),
  ]);
  const clockIn = day?.actualClockIn ?? null;
  // Match the employee submission path for overnight clock-outs: actual
  // clock-in takes precedence over a planned start.
  const reference = type === "CLOCK_OUT" ? clockIn ?? schedule?.expectedStart : null;
  let at: Date | null = null;
  if (hm) {
    try { at = manualPunchInstant({ type, ymd: ymdFromDayKey(dayStart), hm, timeZone, reference }); }
    catch { /* Never substitute the time of approval for an invalid time. */ }
  }
  return { type, at, hm, clockIn, dayStart, scheduleId: schedule?.id ?? null, actualClockOut: day?.actualClockOut ?? null };
}

export type ClockFixDecisionError = "NOT_FOUND" | "NOT_PENDING" | "OWN_REQUEST" | "OUT_OF_SCOPE" | "CLOCK_FIX_INVALID" | "CLOCK_FIX_FUTURE" | "CLOCK_FIX_ALREADY_RECORDED" | "CLOCK_FIX_TOO_LONG" | "CLOCK_FIX_NO_IN" | "CLOCK_FIX_CHANGED" | "PERIOD_CLOSED";

/** A manager approves or rejects a clock-fix request (staff app). */
export async function decideClockFixRequest(params: {
  companyId: string;
  actor: { userId: string; role: string; email: string };
  requestId: string;
  approve: boolean;
  notes: string | null;
}): Promise<{ ok: true } | { ok: false; error: ClockFixDecisionError }> {
  const { companyId, actor } = params;
  const req = await db.approvalRequest.findFirst({ where: { id: params.requestId, companyId, type: { in: [...CLOCK_FIX_TYPES] } } });
  if (!req) return { ok: false, error: "NOT_FOUND" };
  if (req.status !== "PENDING") return { ok: false, error: "NOT_PENDING" };
  if (req.requestedById === actor.userId) return { ok: false, error: "OWN_REQUEST" };
  const employee = await db.employee.findFirst({
    where: { id: req.employeeId, companyId, deletedAt: null },
    select: { id: true, branchId: true, departmentId: true, userId: true, divisionId: true },
  });
  if (!employee) return { ok: false, error: "NOT_FOUND" };
  if ((await employeeLoginUserIds(companyId, employee.id, employee.userId)).includes(actor.userId)) return { ok: false, error: "OWN_REQUEST" };
  const branchId = req.branchId ?? employee.branchId;
  const authorization = await evaluatePermission({
    companyId, userId: actor.userId, legacyRole: actor.role, permission: "attendance.approve",
    scope: { branchId, departmentId: employee.departmentId, targetEmployeeId: employee.id, targetUserId: employee.userId, divisionId: employee.divisionId },
  });
  if (!authorization.allowed) return { ok: false, error: "OUT_OF_SCOPE" };
  if (authorization.source === "legacy" && actor.role === "BRANCH_MANAGER") {
    const managed = await getManagedBranchIds(actor.userId, companyId);
    if (!branchId || !managed.includes(branchId)) return { ok: false, error: "OUT_OF_SCOPE" };
  }

  const decision = params.approve ? "APPROVED" as const : "REJECTED" as const;
  const timeZone = await getCompanyTimeZone(companyId);
  // Request, punch and derived attendance are one commit. If the recalculation
  // fails, the manager can retry the still-pending request, not a partial approval.
  const result = await db.$transaction(async (tx) => {
    const resolved = params.approve ? await resolveClockFix({ companyId, request: req, timeZone }, tx) : null;
    if (resolved) {
      if (!resolved.at || !resolved.dayStart) return { ok: false as const, error: "CLOCK_FIX_INVALID" as const };
      if (await hasClosedPayrollRange(companyId, resolved.dayStart, resolved.dayStart, tx)) return { ok: false as const, error: "PERIOD_CLOSED" as const };
      if (resolved.at > new Date()) return { ok: false as const, error: "CLOCK_FIX_FUTURE" as const };
      if (resolved.type === "CLOCK_IN" ? resolved.clockIn : resolved.actualClockOut) return { ok: false as const, error: "CLOCK_FIX_ALREADY_RECORDED" as const };
      if (resolved.type === "CLOCK_OUT") {
        if (!resolved.clockIn || resolved.at <= resolved.clockIn) return { ok: false as const, error: "CLOCK_FIX_NO_IN" as const };
        const settings = await tx.companySettings.findUnique({ where: { companyId }, select: { maxShiftMinutes: true } });
        if (resolved.at.getTime() - resolved.clockIn.getTime() > (settings?.maxShiftMinutes ?? 16 * 60) * 60_000)
          return { ok: false as const, error: "CLOCK_FIX_TOO_LONG" as const };
      }
    }
    const updated = await tx.approvalRequest.updateMany({
      where: { id: req.id, companyId, status: "PENDING" },
      data: {
        status: decision,
        approvedById: params.approve ? actor.userId : null,
        approvedAt: params.approve ? new Date() : null,
        rejectedById: params.approve ? null : actor.userId,
        rejectedAt: params.approve ? null : new Date(),
        managerNotes: params.notes,
      },
    });
    if (updated.count !== 1) return { ok: false as const, error: "NOT_PENDING" as const };
    if (!resolved?.at || !resolved.dayStart) return { ok: true as const, attendance: null };
    await tx.punch.create({ data: { companyId, employeeId: req.employeeId, branchId: req.branchId, scheduleId: resolved.scheduleId, type: resolved.type, timestamp: resolved.at, source: "MANUAL_ADJUSTMENT", status: "ACCEPTED", recordedById: actor.userId, insideGeofence: true } });
    const attendance = await recalculateAttendanceDay({ employeeId: req.employeeId, date: resolved.dayStart, timeZone }, tx);
    return { ok: true as const, attendance };
  }, { isolationLevel: "Serializable" }).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return { ok: false as const, error: "CLOCK_FIX_CHANGED" as const };
    throw error;
  });
  if (!result.ok) return result;
  if (result.attendance) await syncAutoOvertimeRequest(result.attendance).catch(error => console.error("[attendance] overtime request sync failed", error));

  await logTenantEvent({ companyId, actorId: actor.userId, actorEmail: actor.email, action: params.approve ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED", entityType: "ApprovalRequest", entityId: req.id, reason: params.notes ?? `${req.type} (staff app)` });
  if (employee.userId) {
    await notifyUsers([{ companyId, userId: employee.userId, eventType: params.approve ? "CLOCK_FIX_APPROVED" : "CLOCK_FIX_REJECTED", title: params.approve ? "CLOCK_FIX_APPROVED" : "CLOCK_FIX_REJECTED", body: "{}", link: "/requests" }]).catch(() => undefined);
  }
  return { ok: true };
}
