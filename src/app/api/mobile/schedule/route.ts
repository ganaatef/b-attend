import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { addDaysYmd, dayKeyFromYmd, tenantYmd } from "@/lib/time/tenant-time";

const DateSchema = z.string().date();

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const fromInput = request.nextUrl.searchParams.get("from");
  const toInput = request.nextUrl.searchParams.get("to");
  const from = fromInput ? DateSchema.safeParse(fromInput) : null;
  const to = toInput ? DateSchema.safeParse(toInput) : null;
  if ((from && !from.success) || (to && !to.success)) {
    return NextResponse.json({ error: "INVALID_DATE_RANGE" }, { status: 400 });
  }

  // Dates are tenant calendar dates; schedule keys are UTC midnight of them.
  const timeZone = await getCompanyTimeZone(context.employee.companyId);
  const fromYmd = from?.data ?? tenantYmd(new Date(), timeZone);
  const toYmd = to?.data ?? addDaysYmd(fromYmd, 14);
  const rangeStart = dayKeyFromYmd(fromYmd);
  const rangeEnd = dayKeyFromYmd(toYmd);
  if (rangeEnd < rangeStart || rangeEnd.getTime() - rangeStart.getTime() > 31 * 24 * 60 * 60 * 1000) {
    return NextResponse.json({ error: "INVALID_DATE_RANGE" }, { status: 400 });
  }
  const rangeEndExclusive = dayKeyFromYmd(addDaysYmd(toYmd, 1));

  const schedules = await db.schedule.findMany({
    where: {
      companyId: context.employee.companyId,
      employeeId: context.employee.id,
      date: { gte: rangeStart, lt: rangeEndExclusive },
    },
    orderBy: { date: "asc" },
    include: {
      branch: { select: { id: true, name: true } },
      shiftPolicy: { select: { name: true } },
    },
  });

  return NextResponse.json({
    schedules: schedules.map((schedule) => ({
      id: schedule.id,
      date: schedule.date,
      expectedStart: schedule.expectedStart,
      expectedEnd: schedule.expectedEnd,
      status: schedule.status,
      notes: schedule.notes,
      branch: schedule.branch,
      shiftName: schedule.shiftPolicy?.name ?? null,
    })),
  });
}
