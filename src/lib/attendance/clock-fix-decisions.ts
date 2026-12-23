/**
 * Requests to fix a missing punch ("I forgot to clock out", manual clock-in /
 * clock-out). Approving one adds the punch at the requested time and
 * recalculates the day. Shared by the website's approvals and the manager
 * screens of the staff app, so both apply the same rules.
 */
import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { recalculateAttendanceDay } from "./engine";
import { manualPunchInstant } from "./clock-rules";
import { employeeLoginUserIds } from "./overtime-requests";
import { getManagedBranchIds } from "@/lib/hr/permissions";
import { normalizeDayKey, tenantDayKey, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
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
}) {
  const { companyId, request: req, timeZone } = params;
  const dayStart = req.date ? normalizeDayKey(req.date) : tenantDayKey(new Date(), timeZone);
  const type = req.type === "MANUAL_CLOCK_IN" ? "CLOCK_IN" as const : "CLOCK_OUT" as const;
  const data = req.requestedData ? JSON.parse(req.requestedData) : {};
  const hm: unknown = type === "CLOCK_IN" ? data.clockIn : data.clockOut;
  // The punch is stamped with that day's schedule so the recalc finds it even
  // outside the shift window; an overnight clock-out goes on the next morning.
  const where = { companyId_employeeId_date: { companyId, employeeId: req.employeeId, date: dayStart } };
  const [schedule, day] = await Promise.all([
    db.schedule.findUnique({ where, select: { id: true, expectedStart: true } }),
    db.attendanceDay.findUnique({ where, select: { actualClockIn: true } }),
  ]);
  const clockIn = day?.actualClockIn ?? null;
  const reference = schedule?.expectedStart ?? (type === "CLOCK_OUT" ? clockIn : null);
  let at: Date | null = null;
  if (typeof hm === "string" && hm) {
    try {
      at = manualPunchInstant({ type, ymd: ymdFromDayKey(dayStart), hm, timeZone, reference });
    } catch {
      // A malformed legacy time: the approval instant is used instead.
    }
  }
  return { type, at, clockIn, dayStart, scheduleId: schedule?.id ?? null };
}

/** Adds the punch an approved clock-fix request asks for and recalculates the day. */
export async function applyApprovedClockFix(params: {
  companyId: string;
  request: { type: string; employeeId: string; branchId: string | null; date: Date | null; requestedData: string | null };
  timeZone: string;
}) {
  const { companyId, request: req, timeZone } = params;
  const { type, at, dayStart, scheduleId } = await resolveClockFix({ companyId, request: req, timeZone });
  const ts = at ?? new Date();
  await db.punch.create({ data: { companyId, employeeId: req.employeeId, branchId: req.branchId, scheduleId, type, timestamp: ts, source: "MANUAL_ADJUSTMENT", status: "ACCEPTED", insideGeofence: true, distanceMeters: 0 } });
  await recalculateAttendanceDay({ employeeId: req.employeeId, date: dayStart, timeZone });
}

export type ClockFixDecisionError = "NOT_FOUND" | "NOT_PENDING" | "OWN_REQUEST" | "OUT_OF_SCOPE";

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
  // Only one decision wins, even if two managers tap at once.
  const updated = await db.approvalRequest.updateMany({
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
  if (updated.count === 0) return { ok: false, error: "NOT_PENDING" };
  if (params.approve) await applyApprovedClockFix({ companyId, request: req, timeZone: await getCompanyTimeZone(companyId) });

  await logTenantEvent({ companyId, actorId: actor.userId, actorEmail: actor.email, action: params.approve ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED", entityType: "ApprovalRequest", entityId: req.id, reason: params.notes ?? `${req.type} (staff app)` });
  if (employee.userId) {
    await notifyUsers([{ companyId, userId: employee.userId, eventType: params.approve ? "CLOCK_FIX_APPROVED" : "CLOCK_FIX_REJECTED", title: params.approve ? "CLOCK_FIX_APPROVED" : "CLOCK_FIX_REJECTED", body: "{}", link: "/requests" }]).catch(() => undefined);
  }
  return { ok: true };
}
