"use server";

/**
 * A manager records an employee's clock-in or clock-out at a chosen branch,
 * e.g. when the employee was suddenly needed at another branch. Needs
 * attendance.approve in the employee's scope; never for oneself. The punch is
 * ACCEPTED with source MANAGER and is audit-logged with actor, reason and branch.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { logTenantEvent } from "@/lib/auth/audit";
import { canApproveAttendanceFor } from "@/lib/attendance/attendance-authz";
import { canPairClockOut, resolveClockContext } from "@/lib/attendance/clock-context";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { validateManagerPunchTime } from "@/lib/attendance/manager-punch-rules";
import { ymdFromDayKey, zonedDateTime } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export type ManagerPunchState = { ok: boolean; error?: string; errorCode?: string; type?: "CLOCK_IN" | "CLOCK_OUT" };

const Schema = z.object({
  employeeId: z.string().min(1),
  branchId: z.string().min(1),
  type: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  /** Empty = now; else "YYYY-MM-DDTHH:mm" on the company's clock. */
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
  reason: z.string().trim().max(500).optional(),
});

export async function recordEmployeePunchAction(_prev: ManagerPunchState, formData: FormData): Promise<ManagerPunchState> {
  try {
    const s = await getSession();
    if (!s || s.kind !== "tenant" || !s.tenantId) return { ok: false, errorCode: "UNAUTHENTICATED", error: "Not authenticated" };
    const tid = s.tenantId;
    const parsed = Schema.safeParse({
      employeeId: formData.get("employeeId"),
      branchId: formData.get("branchId"),
      type: formData.get("type"),
      at: (formData.get("at") as string | null) || undefined,
      reason: (formData.get("reason") as string | null) || undefined,
    });
    if (!parsed.success) return { ok: false, errorCode: "INVALID", error: parsed.error.issues[0]?.message };
    const d = parsed.data;

    const employee = await db.employee.findFirst({
      where: { id: d.employeeId, companyId: tid, deletedAt: null },
      select: { id: true, status: true, userId: true, branchId: true, departmentId: true, fullName: true },
    });
    if (!employee) return { ok: false, errorCode: "NOT_FOUND", error: "Employee not found" };
    // A manager records other people's attendance, never their own.
    if (employee.userId && employee.userId === s.sub) return { ok: false, errorCode: "SELF", error: "You cannot record your own attendance this way" };
    if (employee.status !== "ACTIVE") return { ok: false, errorCode: "INACTIVE", error: "Employee is not active" };
    if (!(await canApproveAttendanceFor({ companyId: tid, userId: s.sub, legacyRole: s.role, employee }))) {
      return { ok: false, errorCode: "FORBIDDEN", error: "You do not have permission to record attendance for this employee" };
    }
    const branch = await db.branch.findFirst({ where: { id: d.branchId, companyId: tid, deletedAt: null }, select: { id: true, name: true } });
    if (!branch) return { ok: false, errorCode: "BRANCH_NOT_FOUND", error: "Branch not found" };

    const timeZone = await getCompanyTimeZone(tid);
    const realNow = new Date();
    const at = d.at ? zonedDateTime(d.at.slice(0, 10), d.at.slice(11, 16), timeZone) : realNow;
    const time = validateManagerPunchTime({ at, now: realNow, reason: d.reason });
    if (!time.ok) return { ok: false, errorCode: time.error, error: time.error };

    // The employee's clock sequence as it stood at that time.
    const clock = await resolveClockContext({ companyId: tid, employeeId: employee.id, now: at, timeZone });
    if (d.type === "CLOCK_IN" && clock.onTheClock) return { ok: false, errorCode: "ALREADY_CLOCKED_IN", error: "Already clocked in. Clock out first." };
    if (d.type === "CLOCK_OUT" && !canPairClockOut(clock.lastPunch, at, clock.lastPunchSchedule)) return { ok: false, errorCode: "CLOCK_IN_REQUIRED", error: "Cannot clock out without clocking in first." };
    if (at.getTime() < realNow.getTime()) {
      const later = await db.punch.findFirst({
        where: { companyId: tid, employeeId: employee.id, status: { not: "REJECTED" }, timestamp: { gt: at, lte: realNow } },
        select: { id: true },
      });
      if (later) return { ok: false, errorCode: "LATER_PUNCH_EXISTS", error: "The employee already has a later punch" };
    }
    const { dayKey, schedule } = clock.forType(d.type);
    const reason = d.reason?.trim() || null;

    const punch = await db.punch.create({
      data: {
        companyId: tid,
        employeeId: employee.id,
        branchId: branch.id,
        scheduleId: schedule?.id ?? null,
        type: d.type,
        timestamp: at,
        insideGeofence: true,
        source: "MANAGER",
        status: "ACCEPTED",
        recordedById: s.sub,
        deviceInfo: JSON.stringify({ platform: "MANAGER", recordedById: s.sub, reason, backdatedMinutes: time.backdatedMinutes }),
        userAgent: "server-action",
      },
    });
    await recalculateAttendanceDay({ employeeId: employee.id, date: dayKey, timeZone });
    await logTenantEvent({
      companyId: tid,
      actorId: s.sub,
      actorEmail: s.email,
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
    revalidatePath("/live");
    revalidatePath("/dashboard");
    revalidatePath(`/employees/${employee.id}`);
    return { ok: true, type: d.type };
  } catch (e) {
    console.error("[live] recordEmployeePunchAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}
