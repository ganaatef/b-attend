import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { resolveClockContext } from "@/lib/attendance/clock-context";
import { SHIFT_WINDOW } from "@/lib/time/tenant-time";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const [settings, clock, recentPunches] = await Promise.all([
    db.companySettings.findUnique({ where: { companyId: context.employee.companyId } }),
    resolveClockContext({ companyId: context.employee.companyId, employeeId: context.employee.id }),
    db.punch.findMany({
      where: { companyId: context.employee.companyId, employeeId: context.employee.id },
      orderBy: { timestamp: "desc" },
      take: 10,
      select: { id: true, type: true, timestamp: true, status: true, insideGeofence: true, distanceMeters: true },
    }),
  ]);

  // The shift the employee's next punch belongs to: the one in progress (a
  // night shift that started yesterday included), else today's.
  const nextAction = clock.onTheClock ? "CLOCK_OUT" as const : "CLOCK_IN" as const;
  const { schedule } = clock.forType(nextAction);
  const scheduleBranch = schedule?.branchId
    ? await db.branch.findFirst({ where: { id: schedule.branchId, companyId: context.employee.companyId }, select: { id: true, name: true } })
    : null;

  const lookback = clock.now.getTime() - SHIFT_WINDOW.OPEN_CLOCK_IN_LOOKBACK_MINUTES * 60_000;
  const lastPunch = recentPunches[0] && recentPunches[0].timestamp.getTime() >= lookback ? recentPunches[0] : null;

  return NextResponse.json({
    employee: {
      id: context.employee.id,
      name: context.employee.fullName,
      arabicName: context.employee.arabicName,
      jobTitle: context.employee.jobTitle,
      branch: context.employee.branch,
    },
    /** The company's IANA time zone; shift and punch times are UTC instants to show in this zone. */
    timezone: clock.timeZone,
    mobileClockEnabled: settings?.enableMobileClock ?? true,
    todaySchedule: schedule ? {
      id: schedule.id,
      expectedStart: schedule.expectedStart,
      expectedEnd: schedule.expectedEnd,
      branch: scheduleBranch,
      shiftName: schedule.shiftPolicy?.name ?? null,
      allowsMobileClockIn: schedule.shiftPolicy?.allowsMobileClockIn ?? true,
    } : null,
    nextAction,
    lastPunch: lastPunch ? { type: lastPunch.type, timestamp: lastPunch.timestamp, status: lastPunch.status } : null,
    recentPunches,
  });
}
