/** A manager records an employee's punch (website and staff app). See live/actions.ts. */
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { canApproveAttendanceFor } from "./attendance-authz";
import { canPairClockOut, resolveClockContext } from "./clock-context";
import { recalculateAttendanceDay } from "./engine";
import { validateManagerPunchTime } from "./manager-punch-rules";
import { ymdFromDayKey, zonedDateTime } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export async function recordManagerPunch(
  actor: { companyId: string; userId: string; role: string; email: string },
  d: { employeeId: string; branchId: string; type: "CLOCK_IN" | "CLOCK_OUT"; at?: string; reason?: string },
): Promise<{ ok: true; type: "CLOCK_IN" | "CLOCK_OUT" } | { ok: false; errorCode: string; error: string }> {
  const { companyId } = actor;
  const employee = await db.employee.findFirst({
    where: { id: d.employeeId, companyId, deletedAt: null },
    select: { id: true, status: true, userId: true, branchId: true, departmentId: true, divisionId: true, fullName: true },
  });
  if (!employee) return { ok: false, errorCode: "NOT_FOUND", error: "Employee not found" };
  // A manager records other people's attendance, never their own.
  if (employee.userId && employee.userId === actor.userId) return { ok: false, errorCode: "SELF", error: "You cannot record your own attendance this way" };
  if (employee.status !== "ACTIVE") return { ok: false, errorCode: "INACTIVE", error: "Employee is not active" };
  if (!(await canApproveAttendanceFor({ companyId, userId: actor.userId, legacyRole: actor.role, employee }))) {
    return { ok: false, errorCode: "FORBIDDEN", error: "You do not have permission to record attendance for this employee" };
  }
  const branch = await db.branch.findFirst({ where: { id: d.branchId, companyId, deletedAt: null }, select: { id: true, name: true } });
  if (!branch) return { ok: false, errorCode: "BRANCH_NOT_FOUND", error: "Branch not found" };

  const timeZone = await getCompanyTimeZone(companyId);
  const realNow = new Date();
  const at = d.at ? zonedDateTime(d.at.slice(0, 10), d.at.slice(11, 16), timeZone) : realNow;
  const time = validateManagerPunchTime({ at, now: realNow, reason: d.reason });
  if (!time.ok) return { ok: false, errorCode: time.error, error: time.error };

  // The employee's clock sequence as it stood at that time.
  const clock = await resolveClockContext({ companyId, employeeId: employee.id, now: at, timeZone });
  if (d.type === "CLOCK_IN" && clock.onTheClock) return { ok: false, errorCode: "ALREADY_CLOCKED_IN", error: "Already clocked in. Clock out first." };
  if (d.type === "CLOCK_OUT" && !canPairClockOut(clock.lastPunch, at, clock.lastPunchSchedule, clock.maxShiftMinutes)) return { ok: false, errorCode: "CLOCK_IN_REQUIRED", error: "Cannot clock out without clocking in first." };
  if (at.getTime() < realNow.getTime()) {
    const later = await db.punch.findFirst({
      where: { companyId, employeeId: employee.id, status: { not: "REJECTED" }, timestamp: { gt: at, lte: realNow } },
      select: { id: true },
    });
    if (later) return { ok: false, errorCode: "LATER_PUNCH_EXISTS", error: "The employee already has a later punch" };
  }
  const { dayKey, schedule } = clock.forType(d.type);
  const reason = d.reason?.trim() || null;

  const punch = await db.punch.create({
    data: {
      companyId,
      employeeId: employee.id,
      branchId: branch.id,
      scheduleId: schedule?.id ?? null,
      type: d.type,
      timestamp: at,
      insideGeofence: true,
      source: "MANAGER",
      status: "ACCEPTED",
      recordedById: actor.userId,
      deviceInfo: JSON.stringify({ platform: "MANAGER", recordedById: actor.userId, reason, backdatedMinutes: time.backdatedMinutes }),
      userAgent: "server-action",
    },
  });
  await recalculateAttendanceDay({ employeeId: employee.id, date: dayKey, timeZone });
  await logTenantEvent({
    companyId,
    actorId: actor.userId,
    actorEmail: actor.email,
    action: "ATTENDANCE_RECORDED_BY_MANAGER",
    entityType: "Punch",
    entityId: punch.id,
    reason: reason ?? undefined,
    afterData: {
      employeeId: employee.id,
      type: d.type,
      at: at.toISOString(),
      attendanceDay: ymdFromDayKey(dayKey),
      branchId: branch.id,
      branchName: branch.name,
      employeeBranchId: employee.branchId,
      backdatedMinutes: time.backdatedMinutes,
    },
  });
  return { ok: true, type: d.type };
}
