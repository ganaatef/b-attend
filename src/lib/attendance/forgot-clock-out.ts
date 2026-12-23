/**
 * "I forgot to clock out": the employee says when they actually left, and a
 * manager approves it (the approval adds the clock-out punch, see
 * decideRequestAction). Used when the clock-out wasn't recorded, e.g. they
 * left the branch without punching and the app now hides the button.
 */
import { db } from "@/lib/db";
import { dayKeyFromYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { manualPunchInstant } from "./clock-rules";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { overtimeApproverUserIds } from "./overtime-requests";
import { notifyUsers } from "@/lib/notifications/push";
import { logTenantEvent } from "@/lib/auth/audit";

export type ForgotClockOutError =
  | "INVALID_TIME"
  | "NO_OPEN_CLOCK_IN"
  | "TIME_BEFORE_CLOCK_IN"
  | "TIME_IN_FUTURE"
  | "TOO_LONG"
  | "ALREADY_REQUESTED";

/** The latest day (last 7 days) with a clock-in and no clock-out, if any. */
export async function findDayMissingClockOut(companyId: string, employeeId: string) {
  const since = new Date(Date.now() - 7 * 86_400_000);
  const day = await db.attendanceDay.findFirst({
    where: { companyId, employeeId, actualClockIn: { not: null, gte: since }, actualClockOut: null },
    orderBy: { date: "desc" },
    select: { date: true, actualClockIn: true },
  });
  if (!day?.actualClockIn) return null;
  const pending = await db.approvalRequest.findFirst({
    where: { companyId, employeeId, date: day.date, type: { in: ["MANUAL_CLOCK_OUT", "MISSING_CLOCK_OUT"] }, status: "PENDING" },
    select: { id: true, requestedData: true },
  });
  return { ymd: ymdFromDayKey(day.date), clockIn: day.actualClockIn, pendingRequestId: pending?.id ?? null };
}

export async function submitForgotClockOut(input: {
  companyId: string;
  employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null; fullName: string; arabicName: string | null };
  requestedById: string;
  actorEmail: string;
  ymd: string;
  hm: string;
  reason: string;
  now?: Date;
}): Promise<{ ok: true; requestId: string } | { ok: false; code: ForgotClockOutError }> {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.hm) || !/^\d{4}-\d{2}-\d{2}$/.test(input.ymd)) return { ok: false, code: "INVALID_TIME" };
  const now = input.now ?? new Date();
  const timeZone = await getCompanyTimeZone(input.companyId);
  const dayKey = dayKeyFromYmd(input.ymd);
  const day = await db.attendanceDay.findUnique({
    where: { companyId_employeeId_date: { companyId: input.companyId, employeeId: input.employee.id, date: dayKey } },
    select: { actualClockIn: true, actualClockOut: true },
  });
  if (!day?.actualClockIn || day.actualClockOut) return { ok: false, code: "NO_OPEN_CLOCK_IN" };
  // Same rule the approval uses: an earlier wall time means the next morning.
  const at = manualPunchInstant({ type: "CLOCK_OUT", ymd: input.ymd, hm: input.hm, timeZone, reference: day.actualClockIn });
  if (at <= day.actualClockIn) return { ok: false, code: "TIME_BEFORE_CLOCK_IN" };
  if (at > now) return { ok: false, code: "TIME_IN_FUTURE" };
  // A forgotten clock-out may claim the company's longest shift at most.
  const settings = await db.companySettings.findUnique({ where: { companyId: input.companyId }, select: { maxShiftMinutes: true } });
  if (at.getTime() - day.actualClockIn.getTime() > (settings?.maxShiftMinutes ?? 16 * 60) * 60_000) return { ok: false, code: "TOO_LONG" };
  const existing = await db.approvalRequest.findFirst({
    where: { companyId: input.companyId, employeeId: input.employee.id, date: dayKey, type: { in: ["MANUAL_CLOCK_OUT", "MISSING_CLOCK_OUT"] }, status: "PENDING" },
    select: { id: true },
  });
  if (existing) return { ok: false, code: "ALREADY_REQUESTED" };

  const req = await db.approvalRequest.create({
    data: {
      companyId: input.companyId,
      employeeId: input.employee.id,
      branchId: input.employee.branchId,
      date: dayKey,
      type: "MANUAL_CLOCK_OUT",
      reason: input.reason,
      requestedData: JSON.stringify({ clockOut: input.hm }),
      status: "PENDING",
      requestedById: input.requestedById,
    },
    select: { id: true },
  });
  await logTenantEvent({ companyId: input.companyId, actorId: input.requestedById, actorEmail: input.actorEmail, action: "APPROVAL_SUBMITTED", entityType: "ApprovalRequest", entityId: req.id, reason: "MANUAL_CLOCK_OUT" });

  const recipients = await overtimeApproverUserIds({ companyId: input.companyId, level: "BRANCH", employee: input.employee });
  await notifyUsers(recipients.map((userId) => ({
    companyId: input.companyId,
    userId,
    eventType: "CLOCK_OUT_REQUESTED",
    title: input.employee.arabicName ? `${input.employee.arabicName} · ${input.employee.fullName}` : input.employee.fullName,
    body: JSON.stringify({ date: input.ymd, time: input.hm }),
    link: `/approvals/${req.id}`,
  }))).catch(() => undefined);
  return { ok: true, requestId: req.id };
}
