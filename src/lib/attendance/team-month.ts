import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, scopeReaches, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { payableEmployeesWhere } from "@/lib/hr/payable-employees";
import { hasClosedPayrollRange, payrollPeriod } from "@/lib/hr/payroll-period";
import { addDaysYmd, dayKeyFromYmd, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export const TEAM_MONTH_PAGE_SIZE = 40;
export const MONTH_FILTERS = ["all", "issues", "absent", "missing", "pending"] as const;
export type MonthFilter = typeof MONTH_FILTERS[number];
type Actor = { companyId: string; userId: string; role: string };
type DayRecord = { status: string; actualClockIn: Date | null; actualClockOut: Date | null; workedMinutes: number; overtimeMinutes: number; absenceKind: string | null };
export type CellStatus = "WORKED" | "ABSENT" | "MISSING" | "PENDING" | "REST" | "LEAVE" | "HOLIDAY" | "ONGOING" | "SCHEDULED" | "NO_RECORD" | "NOT_EMPLOYED";

/** A missing record is not proof of absence. Future/ongoing shifts cannot be counted as missing clock-outs. */
export function monthCellStatus(day: DayRecord | undefined, schedule: string | undefined, ymd: string, today: string, employed: boolean): CellStatus {
  if (!employed) return "NOT_EMPLOYED";
  if (day) {
    if (day.status === "LEAVE") return "LEAVE";
    if (day.status === "OFF") return "REST";
    if (day.status === "HOLIDAY") return "HOLIDAY";
    if (day.status === "ABSENT") return ymd < today ? "ABSENT" : "SCHEDULED";
    if (day.status === "PENDING_APPROVAL" || day.status === "OUTSIDE_GEOFENCE") return "PENDING";
    if (day.actualClockIn && !day.actualClockOut || day.status === "MISSING_CLOCK_OUT") return ymd < today ? "MISSING" : "ONGOING";
    if (day.actualClockIn || day.workedMinutes > 0) return "WORKED";
  }
  if (schedule === "LEAVE") return "LEAVE";
  if (schedule === "OFF") return "REST";
  if (schedule === "SCHEDULED") return "SCHEDULED";
  return "NO_RECORD";
}

export async function loadTeamMonth(actor: Actor, options: { year: number; month: number; q?: string; branch?: string; department?: string; filter?: string; page?: number }) {
  const { companyId, userId, role } = actor;
  const [scope, approvalScope, timeZone, period] = await Promise.all([
    getPermissionAccessScopes({ companyId, userId, legacyRole: role, permission: "attendance.team.view" }),
    getPermissionAccessScopes({ companyId, userId, legacyRole: role, permission: "attendance.approve" }),
    getCompanyTimeZone(companyId), payrollPeriod(companyId, options.year, options.month),
  ]);
  if (!hasTeamAccess(scope)) return null;
  const today = tenantToday(timeZone).ymd;
  const start = ymdFromDayKey(period.start), end = ymdFromDayKey(period.end);
  const dates: string[] = [];
  for (let ymd = start; ymd <= end && dates.length <= 62; ymd = addDaysYmd(ymd, 1)) dates.push(ymd);
  if (!dates.length || dates.length > 62) return { invalidPeriod: true as const };
  const range = { gte: period.start, lte: period.end };
  // Exclude only the real linked employee IDs; keep employees without logins.
  const [own, reverse] = await Promise.all([db.user.findFirst({ where: { companyId, id: userId }, select: { employeeId: true } }), db.employee.findMany({ where: { companyId, userId, deletedAt: null }, select: { id: true } })]);
  const ownIds = [...new Set([own?.employeeId, ...reverse.map(e=>e.id)].filter((x): x is string => Boolean(x)))];
  const base: Prisma.EmployeeWhereInput = { AND: [payableEmployeesWhere(companyId, period), teamEmployeeScopeWhere(scope), ...(ownIds.length ? [{ id: { notIn: ownIds } }] : [])] };
  const q = (options.q ?? "").trim().slice(0, 100);
  const filter = MONTH_FILTERS.includes(options.filter as MonthFilter) ? options.filter as MonthFilter : "all";
  const missing: Prisma.AttendanceDayWhereInput = { date: { ...range, lt: dayKeyFromYmd(today) }, OR: [{ status: "MISSING_CLOCK_OUT" }, { actualClockIn: { not: null }, actualClockOut: null, status: { notIn: ["LEAVE", "OFF", "HOLIDAY", "ABSENT", "PENDING_APPROVAL", "OUTSIDE_GEOFENCE"] } }] };
  const absent: Prisma.AttendanceDayWhereInput = { date: { ...range, lt: dayKeyFromYmd(today) }, status: "ABSENT" };
  const pending: Prisma.AttendanceDayWhereInput = { date: range, status: { in: ["PENDING_APPROVAL", "OUTSIDE_GEOFENCE"] } };
  const status = filter === "absent" ? absent : filter === "missing" ? missing : filter === "pending" ? pending : filter === "issues" ? { OR: [absent, missing, pending] } : null;
  const where: Prisma.EmployeeWhereInput = { AND: [base, ...(options.branch ? [{ branchId: options.branch }] : []), ...(options.department ? [{ departmentId: options.department }] : []), ...(q ? [{ OR: [{ fullName: { contains: q, mode: "insensitive" } }, { arabicName: { contains: q, mode: "insensitive" } }, { employeeCode: { contains: q, mode: "insensitive" } }] }] as Prisma.EmployeeWhereInput[] : []), ...(status ? [{ attendanceDays: { some: { companyId, ...status } } }] : [])] };
  const [total, branchRows, departmentRows, closed] = await Promise.all([
    db.employee.count({ where }),
    db.employee.findMany({ where: { AND: [base, { branchId: { not: null } }] }, distinct: ["branchId"], select: { branch: { select: { id: true, name: true } } } }),
    db.employee.findMany({ where: { AND: [base, { departmentId: { not: null } }] }, distinct: ["departmentId"], select: { department: { select: { id: true, name: true } } } }),
    hasClosedPayrollRange(companyId, period.start, period.end),
  ]);
  const pages = Math.max(1, Math.ceil(total / TEAM_MONTH_PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(options.page || 1)));
  const employees = await db.employee.findMany({
    where, orderBy: [{ fullName: "asc" }, { id: "asc" }], skip: (page - 1) * TEAM_MONTH_PAGE_SIZE, take: TEAM_MONTH_PAGE_SIZE,
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, departmentId: true, branchId: true, divisionId: true, startDate: true, startDateConfirmed: true, endDate: true, branch: { select: { name: true } }, department: { select: { name: true } }, attendanceDays: { where: { companyId, date: range }, select: { date: true, status: true, actualClockIn: true, actualClockOut: true, workedMinutes: true, overtimeMinutes: true, absenceKind: true, lateMinutes: true, earlyLeaveMinutes: true, payrollLocked: true } }, schedules: { where: { companyId, date: range }, select: { date: true, status: true } } },
  });
  const rows = employees.map(e => {
    const actual = new Map(e.attendanceDays.map(d => [ymdFromDayKey(d.date), d]));
    const planned = new Map(e.schedules.map(d => [ymdFromDayKey(d.date), d.status]));
    const canCorrect = scopeReaches(approvalScope, e);
    const cells = dates.map(date => {
      const day = actual.get(date);
      const employed = !(e.startDateConfirmed && e.startDate && date < ymdFromDayKey(e.startDate)) && !(e.endDate && date > ymdFromDayKey(e.endDate));
      const state = monthCellStatus(day, planned.get(date), date, today, employed);
      // This only opens the real scoped correction flow; no edit in the grid.
      const actionable = canCorrect && !closed && !day?.payrollLocked && Boolean(day) && (state === "ABSENT" || state === "MISSING");
      return { date, state, actionable, absenceKind: day?.absenceKind ?? null, clockIn: day?.actualClockIn ?? null, clockOut: day?.actualClockOut ?? null, workedMinutes: day?.workedMinutes ?? 0, overtimeMinutes: day?.overtimeMinutes ?? 0, lateMinutes: day?.lateMinutes ?? 0, earlyLeaveMinutes: day?.earlyLeaveMinutes ?? 0 };
    });
    return { id: e.id, name: e.fullName, arabicName: e.arabicName, code: e.employeeCode, branch: e.branch?.name, department: e.department?.name, canCorrect, cells };
  });
  const optionsByName = (values: Array<{ id: string; name: string } | null>) => values.filter((x): x is { id: string; name: string } => x !== null).sort((a, b) => a.name.localeCompare(b.name));
  return { invalidPeriod: false as const, rows, dates, page, pages, total, timeZone, closed, start, end, branches: optionsByName(branchRows.map(r => r.branch)), departments: optionsByName(departmentRows.map(r => r.department)), q, filter };
}
