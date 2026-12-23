/**
 * How many absences of a payroll month may still become a weekly rest day.
 *
 * Fixed day off (every Friday): as many as that weekday comes in the month, 4
 * or 5, and those are off by themselves; one is left to move only when the
 * employee worked on their day off. No fixed day: 4 or 5 a month (one per
 * Friday in it, times the company's rest days a week), on any days.
 */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDaysYmd, dayKeyFromYmd, tenantYmd, weekdayOfYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { isWeeklyDayOff, resolveWeeklyDaysOff } from "./work-rules";
import { eachYmd, weekOf } from "./unscheduled-absence";
import { loadHolidayYmds } from "./holidays";

const FRIDAY = 5;
export type RestAllowance = { limit: number; used: number; left: number; fixed: boolean };

export function restAllowance(input: { days: string[]; daysOff: ReturnType<typeof resolveWeeklyDaysOff>; restDaysPerWeek: number; rested: ReadonlySet<string>; worked: ReadonlySet<string>; holidays: ReadonlySet<string> }): RestAllowance {
  const fixed = input.daysOff.length > 0;
  const natural = fixed ? input.days.filter((d) => isWeeklyDayOff(d, input.daysOff)) : [];
  const limit = fixed ? natural.length : input.days.filter((d) => weekdayOfYmd(d) === FRIDAY).length * Math.max(1, input.restDaysPerWeek);
  // A public holiday gives nobody their weekly rest.
  const taken = new Set(input.days.filter((d) => input.rested.has(d) && !input.holidays.has(d)));
  for (const d of natural) if (!input.worked.has(d)) taken.add(d);
  return { limit, used: taken.size, left: Math.max(0, limit - taken.size), fixed };
}

export async function loadRestAllowance(companyId: string, employeeId: string, period: { start: Date; end: Date }, client: Prisma.TransactionClient = db): Promise<RestAllowance> {
  const range = { gte: period.start, lte: period.end };
  const timeZone = await getCompanyTimeZone(companyId);
  const [employee, settings, records, schedules] = await Promise.all([
    client.employee.findFirstOrThrow({ where: { id: employeeId, companyId }, select: { startDate: true, startDateConfirmed: true, endDate: true, weeklyDaysOff: true, defaultShiftPolicy: { select: { weekendDays: true } } } }),
    client.companySettings.findUnique({ where: { companyId }, select: { restDaysPerWeek: true } }),
    client.attendanceDay.findMany({ where: { companyId, employeeId, date: range }, select: { date: true, status: true, actualClockIn: true } }),
    client.schedule.findMany({ where: { companyId, employeeId, date: { gte: dayKeyFromYmd(weekOf(ymdFromDayKey(period.start))), lte: dayKeyFromYmd(addDaysYmd(ymdFromDayKey(period.end), 6)) } }, select: { date: true, status: true } }),
  ]);
  const from = employee.startDateConfirmed && employee.startDate && employee.startDate > period.start ? employee.startDate : period.start;
  const to = employee.endDate && employee.endDate < period.end ? employee.endDate : period.end;
  const days = eachYmd(ymdFromDayKey(from), ymdFromDayKey(to));
  const today = tenantYmd(new Date(), timeZone);
  const recorded = new Map(records.map((r) => [ymdFromDayKey(r.date), r]));
  const scheduled = new Map(schedules.map((s) => [ymdFromDayKey(s.date), s.status]));
  const planned = new Set([...scheduled].filter(([, status]) => status === "SCHEDULED" || status === "ABSENT").map(([ymd]) => weekOf(ymd)));
  const rested = new Set(days.filter((d) => {
    const record = recorded.get(d);
    if (record?.actualClockIn) return false;
    if (record?.status === "OFF" || scheduled.get(d) === "OFF") return true;
    // A blank day in a planned week was a rest day.
    return !record && !scheduled.has(d) && d < today && planned.has(weekOf(d));
  }));
  const worked = new Set(records.filter((r) => r.actualClockIn).map((r) => ymdFromDayKey(r.date)));
  return restAllowance({ days, daysOff: resolveWeeklyDaysOff(employee, employee.defaultShiftPolicy), restDaysPerWeek: settings?.restDaysPerWeek ?? 1, rested, worked, holidays: await loadHolidayYmds(companyId, days[0] ?? today, days.at(-1) ?? today) });
}
