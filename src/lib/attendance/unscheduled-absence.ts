/**
 * Staff who work without a schedule: every working day they do not come is an
 * absence, until a manager says it was their weekly rest, a leave, a mission...
 *
 * Not absent: public holidays, their own weekly days off, approved leave, days
 * before their first punch (the company may still be handing out the app) and
 * blank days in a week that does have shifts planned for them.
 */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDaysYmd, dayKeyFromYmd, tenantYmd, weekdayOfYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { resolveTimeZone } from "@/lib/time/tenant-time";
import { effectiveDayType } from "./work-rules";
import { loadHolidayYmds } from "./holidays";

/** The Saturday that starts this date's week. */
export const weekOf = (ymd: string) => addDaysYmd(ymd, -((weekdayOfYmd(ymd) + 1) % 7));

export const eachYmd = (from: string, to: string) => {
  const list: string[] = [];
  for (let d = from; d <= to; d = addDaysYmd(d, 1)) list.push(d);
  return list;
};

export type UnscheduledAbsence = { employeeId: string; branchId: string | null; ymd: string };

/** Absent days in [from, to] of staff with no shift that day. Days that already have a record are included only for one employee. */
export async function unscheduledAbsences(companyId: string, from: string, to: string, employeeId?: string, client: Prisma.TransactionClient | typeof db = db): Promise<UnscheduledAbsence[]> {
  const settings = await client.companySettings.findUnique({ where: { companyId }, select: { autoAbsenceFrom: true, timezone: true } });
  if (!settings?.autoAbsenceFrom) return [];
  const timeZone = resolveTimeZone(settings.timezone);
  const since = addDaysYmd(tenantYmd(settings.autoAbsenceFrom, timeZone), 1);
  const start = from > since ? from : since;
  if (start > to) return [];
  const range = { gte: dayKeyFromYmd(start), lte: dayKeyFromYmd(to) };
  const employees = await client.employee.findMany({
    where: {
      companyId, deletedAt: null, attendanceExempt: false, ...(employeeId ? { id: employeeId } : {}),
      OR: [{ status: "ACTIVE" }, { status: "LEFT", endDate: { gte: range.gte } }],
    },
    select: { id: true, branchId: true, startDate: true, endDate: true, weeklyDaysOff: true, dailyWorkMinutes: true, defaultShiftPolicy: { select: { weekendDays: true, overtimeStartsAfterMinutes: true } } },
  });
  if (employees.length === 0) return [];
  const who = employeeId ? { employeeId } : {};
  const [firstPunch, schedules, leaves, recorded, holidayYmds] = await Promise.all([
    client.punch.groupBy({ by: ["employeeId"], where: { companyId, ...who, status: { not: "REJECTED" } }, _min: { timestamp: true } }),
    client.schedule.findMany({ where: { companyId, ...who, date: { gte: dayKeyFromYmd(weekOf(start)), lte: dayKeyFromYmd(addDaysYmd(weekOf(to), 6)) } }, select: { employeeId: true, date: true, status: true } }),
    client.leaveRequest.findMany({ where: { companyId, ...who, status: "APPROVED", startDate: { lte: range.lte }, endDate: { gte: range.gte } }, select: { employeeId: true, startDate: true, endDate: true } }),
    employeeId ? [] : client.attendanceDay.findMany({ where: { companyId, date: range }, select: { employeeId: true, date: true } }),
    loadHolidayYmds(companyId, start, to, client),
  ]);
  const first = new Map(firstPunch.flatMap((p) => (p._min.timestamp ? [[p.employeeId, tenantYmd(p._min.timestamp, timeZone)] as const] : [])));
  const taken = new Set([...schedules, ...recorded].map((r) => `${r.employeeId}|${ymdFromDayKey(r.date)}`));
  // Rest days and leave written for one day do not make it a planned week.
  const planned = new Set(schedules.filter((s) => s.status === "SCHEDULED" || s.status === "ABSENT").map((s) => `${s.employeeId}|${weekOf(ymdFromDayKey(s.date))}`));
  const leaveOf = new Map<string, typeof leaves>();
  for (const l of leaves) leaveOf.set(l.employeeId, [...(leaveOf.get(l.employeeId) ?? []), l]);

  const days = eachYmd(start, to);
  return employees.flatMap((e) => {
    const began = first.get(e.id);
    if (!began) return [];
    const startYmd = e.startDate ? ymdFromDayKey(e.startDate) : began, endYmd = e.endDate ? ymdFromDayKey(e.endDate) : null;
    return days.filter((ymd) => {
      if (ymd < began || ymd < startYmd || (endYmd && ymd > endYmd)) return false;
      if (taken.has(`${e.id}|${ymd}`) || planned.has(`${e.id}|${weekOf(ymd)}`)) return false;
      if (effectiveDayType({ ymd, hasSchedule: false, employee: e, policy: e.defaultShiftPolicy, holidayYmds }) !== "WORKDAY") return false;
      const key = dayKeyFromYmd(ymd);
      return !(leaveOf.get(e.id) ?? []).some((l) => l.startDate <= key && l.endDate >= key);
    }).map((ymd) => ({ employeeId: e.id, branchId: e.branchId, ymd }));
  });
}
