/**
 * B-Attend Staff: who can take or exchange one of my shifts.
 * GET ?scheduleId= — active colleagues in the shift's branch, each with their
 * own shift that day (if any) and their next shifts in the coming 14 days,
 * so the app can offer "take my shift" (free that day) or "exchange".
 */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { addDaysYmd, dayKeyFromYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { companyId, id: employeeId } = context.employee;
  const scheduleId = request.nextUrl.searchParams.get("scheduleId") ?? "";
  const mine = await db.schedule.findFirst({ where: { id: scheduleId, companyId, employeeId } });
  if (!mine || !mine.branchId) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const ymd = ymdFromDayKey(mine.date);
  const until = dayKeyFromYmd(addDaysYmd(ymd, 14));
  const colleagues = await db.employee.findMany({
    where: { companyId, branchId: mine.branchId, status: "ACTIVE", deletedAt: null, id: { not: employeeId } },
    select: { id: true, fullName: true, arabicName: true, jobTitle: true },
    orderBy: { fullName: "asc" },
    take: 200,
  });
  const now = new Date();
  const schedules = await db.schedule.findMany({
    where: { companyId, employeeId: { in: colleagues.map((c) => c.id) }, status: "SCHEDULED", date: { gte: dayKeyFromYmd(addDaysYmd(ymd, -14)), lte: until }, expectedStart: { gt: now } },
    select: { id: true, employeeId: true, date: true, expectedStart: true, expectedEnd: true },
    orderBy: { date: "asc" },
  });
  return NextResponse.json({
    myShift: { id: mine.id, date: ymd, start: mine.expectedStart, end: mine.expectedEnd },
    colleagues: colleagues.map((c) => {
      const theirs = schedules.filter((s) => s.employeeId === c.id);
      const sameDay = theirs.find((s) => ymdFromDayKey(s.date) === ymd) ?? null;
      return {
        id: c.id,
        name: c.fullName,
        arabicName: c.arabicName,
        jobTitle: c.jobTitle,
        freeThatDay: !sameDay,
        shifts: theirs.map((s) => ({ id: s.id, date: ymdFromDayKey(s.date), start: s.expectedStart, end: s.expectedEnd })),
      };
    }),
  });
}
