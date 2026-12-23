/** Who is in, late, missing or off right now, for the manager's team tab. */
import { effectiveDayType } from "@/lib/attendance/work-rules";
import { loadHolidayYmds } from "@/lib/attendance/holidays";
import { shiftFlag } from "@/lib/attendance/shift-flags";
import { weekOf } from "@/lib/attendance/unscheduled-absence";
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { addDaysYmd, dayKeyFromYmd, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { loadChart, peopleUnder } from "@/lib/org/reporting";
import type { ManagerActor } from "./manager";

export type TodayState = "IN" | "LATE" | "OUT" | "NOT_YET" | "NO_SHOW" | "LEAVE" | "OFF" | "SUSPENDED";

/** Absent this many days in a row: worth the manager's attention. */
export const ABSENCE_ALERT_DAYS = 3;

export async function teamToday(actor: ManagerActor, now: Date = new Date()) {
  const { companyId } = actor;
  const scopes = await getPermissionAccessScopes({ companyId, userId: actor.userId, legacyRole: actor.role, permission: "attendance.team.view" });
  if (!hasTeamAccess(scopes)) return null;
  const { ymd, key } = tenantToday(await getCompanyTimeZone(companyId), now);
  const yesterday = dayKeyFromYmd(addDaysYmd(ymd, -1));
  const employees = await db.employee.findMany({
    where: { companyId, deletedAt: null, status: "ACTIVE", id: { not: actor.employeeId }, ...teamEmployeeScopeWhere(scopes) },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branchId: true, branch: { select: { name: true } }, attendanceExempt: true, weeklyDaysOff: true, defaultShiftPolicy: { select: { weekendDays: true } } },
    orderBy: { fullName: "asc" }, take: 5000,
  });
  const ids = employees.map((e) => e.id);
  const week = weekOf(ymd);
  const [chart, days, schedules, leaves, recent, suspended, plannedWeek, holidayYmds] = await Promise.all([
    loadChart(companyId),
    db.attendanceDay.findMany({ where: { companyId, employeeId: { in: ids }, date: { in: [key, yesterday] } }, select: { employeeId: true, date: true, status: true, actualClockIn: true, actualClockOut: true, scheduledEnd: true, lateMinutes: true, workedMinutes: true, exceptionFlags: true } }),
    db.schedule.findMany({ where: { companyId, employeeId: { in: ids }, date: key, status: "SCHEDULED" }, select: { employeeId: true, expectedStart: true, expectedEnd: true } }),
    db.leaveRequest.findMany({ where: { companyId, employeeId: { in: ids }, status: "APPROVED", startDate: { lte: key }, endDate: { gte: key } }, select: { employeeId: true } }),
    db.attendanceDay.findMany({ where: { companyId, employeeId: { in: ids }, date: { gte: dayKeyFromYmd(addDaysYmd(ymd, -30)), lt: key } }, select: { employeeId: true, date: true, status: true }, orderBy: { date: "desc" } }),
    db.investigation.findMany({ where: { companyId, employeeId: { in: ids }, suspendedFrom: { lte: key }, suspendedUntil: { gte: key } }, select: { employeeId: true } }),
    db.schedule.findMany({ where: { companyId, employeeId: { in: ids }, date: { gte: dayKeyFromYmd(week), lte: dayKeyFromYmd(addDaysYmd(week, 6)) }, status: { in: ["SCHEDULED", "ABSENT"] } }, select: { employeeId: true }, distinct: ["employeeId"] }),
    loadHolidayYmds(companyId, ymd, ymd),
  ]);
  const planned = new Set(plannedWeek.map((s) => s.employeeId));
  const longest = await db.companySettings.findUnique({ where: { companyId }, select: { maxShiftMinutes: true } });
  const openSince = new Date(now.getTime() - (longest?.maxShiftMinutes ?? 960) * 60_000);
  const isSuspended = new Set(suspended.map((s) => s.employeeId));
  const onLeave = new Set(leaves.map((l) => l.employeeId));
  const byEmployee = <T extends { employeeId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const row of rows) { const list = map.get(row.employeeId); if (list) list.push(row); else map.set(row.employeeId, [row]); }
    return map;
  };
  const daysOf = byEmployee(days), recentOf = byEmployee(recent);
  const shiftOf = new Map(schedules.map((s) => [s.employeeId, s]));

  const people = employees.map((e) => {
    const own = daysOf.get(e.id) ?? [];
    const today = own.find((d) => ymdFromDayKey(d.date) === ymd);
    // Last night's shift still open counts as working now.
    const night = own.find((d) => ymdFromDayKey(d.date) !== ymd && d.actualClockIn && !d.actualClockOut && (d.scheduledEnd ? d.scheduledEnd > now : d.actualClockIn > openSince));
    const day = today?.actualClockIn ? today : night ?? today;
    const shift = shiftOf.get(e.id);
    let state: TodayState;
    if (day?.actualClockIn) state = day.actualClockOut ? "OUT" : day.lateMinutes > 0 ? "LATE" : "IN";
    else if (isSuspended.has(e.id)) state = "SUSPENDED";
    else if (onLeave.has(e.id) || today?.status === "LEAVE") state = "LEAVE";
    // Works without a schedule: expected today unless it is their day off.
    else if (!shift) state = !e.attendanceExempt && !planned.has(e.id) && effectiveDayType({ ymd, hasSchedule: false, employee: e, policy: e.defaultShiftPolicy, holidayYmds }) === "WORKDAY" ? "NOT_YET" : "OFF";
    else state = shift.expectedStart && shift.expectedStart <= now ? "NO_SHOW" : "NOT_YET";
    // Consecutive recorded absences before today (days off in between don't break the run).
    let absentRun = 0;
    if (!day?.actualClockIn && state !== "SUSPENDED") {
      for (const d of recentOf.get(e.id) ?? []) {
        if (["OFF", "HOLIDAY"].includes(d.status)) continue;
        if (d.status !== "ABSENT") break;
        absentRun++;
      }
    }
    return {
      id: e.id, name: e.arabicName || e.fullName, nameEn: e.fullName, code: e.employeeCode, jobTitle: e.jobTitle, branchId: e.branchId, branch: e.branch?.name ?? null,
      state, clockIn: day?.actualClockIn ?? null, clockOut: day?.actualClockOut ?? null, lateMinutes: day?.lateMinutes ?? 0,
      flag: day?.actualClockIn ? shiftFlag(day) : null,
      shiftStart: shift?.expectedStart ?? null, shiftEnd: shift?.expectedEnd ?? null, absentRun,
      /** Their own manager, and how many people are under them: the app groups a big team by its managers. */
      managerId: chart.bossOf.get(e.id) ?? null, teamSize: chart.reportsOf.has(e.id) ? peopleUnder(chart, e.id).length : 0,
    };
  });
  const count = (...states: TodayState[]) => people.filter((p) => states.includes(p.state)).length;
  const order: TodayState[] = ["NO_SHOW", "LATE", "IN", "NOT_YET", "OUT", "LEAVE", "SUSPENDED", "OFF"];
  return {
    date: ymd,
    me: actor.employeeId || null,
    counts: { total: people.length, present: count("IN", "LATE"), late: people.filter((p) => p.lateMinutes > 0).length, noShow: count("NO_SHOW"), leave: count("LEAVE"), notYet: count("NOT_YET"), off: count("OFF", "SUSPENDED"), out: count("OUT"), noShift: people.filter((p) => p.flag === "NO_SHIFT").length, outsideShift: people.filter((p) => p.flag === "OUTSIDE_SHIFT").length },
    alerts: people.filter((p) => p.absentRun >= ABSENCE_ALERT_DAYS).map((p) => ({ id: p.id, name: p.name, nameEn: p.nameEn, days: p.absentRun })),
    people: people.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state)),
  };
}
