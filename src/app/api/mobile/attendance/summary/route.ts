import { NextResponse, type NextRequest } from "next/server";
import { shiftFlag } from "@/lib/attendance/shift-flags";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { dayKeyFromYmd, monthRangeYmd, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

const LATE = new Set(["LATE", "LATE_AND_EARLY_LEAVE"]);
const EARLY = new Set(["EARLY_LEAVE", "LATE_AND_EARLY_LEAVE"]);
const NOT_WORKED = new Set(["ABSENT", "OFF", "LEAVE", "HOLIDAY"]);

/**
 * The employee's own month: one row per recorded attendance day plus totals
 * (days worked, late count and minutes, early leave, absences, leave, worked
 * and overtime minutes). ?month=YYYY-MM, default the current tenant month.
 */
export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const timeZone = await getCompanyTimeZone(context.employee.companyId);
  const todayYmd = tenantYmd(new Date(), timeZone);
  const monthParam = request.nextUrl.searchParams.get("month") ?? todayYmd.slice(0, 7);
  const match = MONTH.exec(monthParam);
  if (!match || Number(match[1]) < 2000 || monthParam > todayYmd.slice(0, 7)) {
    return NextResponse.json({ error: "INVALID_MONTH" }, { status: 400 });
  }

  const { start, endExclusive } = monthRangeYmd(`${monthParam}-01`);
  const days = await db.attendanceDay.findMany({
    where: {
      companyId: context.employee.companyId,
      employeeId: context.employee.id,
      date: { gte: dayKeyFromYmd(start), lt: dayKeyFromYmd(endExclusive) },
    },
    orderBy: { date: "asc" },
    select: {
      date: true,
      status: true,
      scheduledStart: true,
      scheduledEnd: true,
      actualClockIn: true,
      actualClockOut: true,
      lateMinutes: true,
      earlyLeaveMinutes: true,
      workedMinutes: true,
      overtimeMinutes: true,
      requiresApproval: true, exceptionFlags: true,
      branch: { select: { name: true } },
    },
  });

  const totals = {
    daysWorked: 0,
    lateDays: 0,
    lateMinutes: 0,
    earlyLeaveDays: 0,
    earlyLeaveMinutes: 0,
    absentDays: 0,
    leaveDays: 0,
    missingClockOut: 0,
    workedMinutes: 0,
    overtimeMinutes: 0,
  };
  for (const day of days) {
    if (!NOT_WORKED.has(day.status) && day.actualClockIn) totals.daysWorked++;
    if (LATE.has(day.status) || day.lateMinutes > 0) {
      totals.lateDays++;
      totals.lateMinutes += day.lateMinutes;
    }
    if (EARLY.has(day.status) || day.earlyLeaveMinutes > 0) {
      totals.earlyLeaveDays++;
      totals.earlyLeaveMinutes += day.earlyLeaveMinutes;
    }
    if (day.status === "ABSENT") totals.absentDays++;
    if (day.status === "LEAVE") totals.leaveDays++;
    if (day.status === "MISSING_CLOCK_OUT") totals.missingClockOut++;
    totals.workedMinutes += day.workedMinutes;
    totals.overtimeMinutes += day.overtimeMinutes;
  }

  return NextResponse.json({
    month: monthParam,
    timezone: timeZone,
    totals,
    days: days.map((day) => ({
      date: ymdFromDayKey(day.date),
      status: day.status,
      flag: shiftFlag(day),
      scheduledStart: day.scheduledStart,
      scheduledEnd: day.scheduledEnd,
      clockIn: day.actualClockIn,
      clockOut: day.actualClockOut,
      lateMinutes: day.lateMinutes,
      earlyLeaveMinutes: day.earlyLeaveMinutes,
      workedMinutes: day.workedMinutes,
      overtimeMinutes: day.overtimeMinutes,
      pendingReview: day.requiresApproval,
      branch: day.branch?.name ?? null,
    })),
  });
}
