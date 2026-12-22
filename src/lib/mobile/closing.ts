/**
 * Month closing for managers (staff app): who on the team still has open
 * issues this month (absences, missing clock-outs, requests waiting), and
 * handling them before payroll: absent days become a leave or a day off,
 * requests are decided through the usual decision functions.
 */
import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { approveLeaveRequest } from "@/lib/hr/leave-decisions";
import { leaveTypeArabicName } from "@/lib/hr/leave-rules";
import { dayKeyFromYmd, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { payrollMonthOf, payrollPeriod } from "@/lib/hr/payroll-period";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { hasTeam, inScope, managerInbox, scopeWhere, type InboxItem, type ManagerActor, type ManagerScopes } from "./manager";

/** The asked month, or the payroll month running today. */
export async function parseMonth(value: string | null, companyId: string): Promise<{ year: number; month: number }> {
  const m = value?.match(/^(\d{4})-(\d{2})$/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return { year: +m[1], month: +m[2] };
  return payrollMonthOf(companyId);
}

export interface ClosingRow {
  id: string;
  name: string;
  arabicName: string | null;
  code: string;
  jobTitle: string | null;
  branch: string | null;
  absent: number;
  missingOut: number;
  pending: number;
}

const ISSUE_TYPES = ["OVERTIME", "MANUAL_CLOCK_IN", "MANUAL_CLOCK_OUT", "MISSING_CLOCK_OUT", "OUTSIDE_GEOFENCE", "ATTENDANCE_ADJUSTMENT"] as const;

/** Team members with something to settle this month, most issues first. */
export async function closingList(actor: ManagerActor, scopes: ManagerScopes, year: number, month: number, branchId?: string | null): Promise<ClosingRow[]> {
  const scope = scopes.overtime;
  if (!hasTeam(scope)) return [];
  const { companyId } = actor;
  const { start, end } = await payrollPeriod(companyId, year, month);
  const todayKey = dayKeyFromYmd(tenantToday(await getCompanyTimeZone(companyId)).ymd);
  const employees = await db.employee.findMany({
    where: { companyId, deletedAt: null, status: "ACTIVE", id: { not: actor.employeeId }, ...scopeWhere(scope), ...(branchId ? { branchId } : {}) },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branchId: true, departmentId: true, divisionId: true, branch: { select: { name: true } } },
    take: 2000,
  });
  const ids = employees.map((e) => e.id);
  if (ids.length === 0) return [];
  const [absent, missing, requests, leaves] = await Promise.all([
    db.attendanceDay.groupBy({ by: ["employeeId"], where: { companyId, employeeId: { in: ids }, date: { gte: start, lte: end }, status: "ABSENT" }, _count: true }),
    db.attendanceDay.groupBy({
      by: ["employeeId"],
      where: { companyId, employeeId: { in: ids }, date: { gte: start, lte: end, lt: todayKey }, OR: [{ status: "MISSING_CLOCK_OUT" }, { actualClockIn: { not: null }, actualClockOut: null }] },
      _count: true,
    }),
    db.approvalRequest.groupBy({ by: ["employeeId"], where: { companyId, employeeId: { in: ids }, status: "PENDING", type: { in: [...ISSUE_TYPES] }, date: { gte: start, lte: end } }, _count: true }),
    hasTeam(scopes.leave)
      ? db.leaveRequest.groupBy({ by: ["employeeId"], where: { companyId, employeeId: { in: ids }, status: "PENDING", startDate: { lte: end }, endDate: { gte: start } }, _count: true })
      : Promise.resolve([] as Array<{ employeeId: string; _count: number }>),
  ]);
  const count = (rows: Array<{ employeeId: string; _count: number }>) => new Map(rows.map((r) => [r.employeeId, r._count]));
  const a = count(absent);
  const m = count(missing);
  const r = count(requests);
  const l = count(leaves);
  return employees
    .map((e) => ({
      id: e.id,
      name: e.fullName,
      arabicName: e.arabicName,
      code: e.employeeCode,
      jobTitle: e.jobTitle,
      branch: e.branch?.name ?? null,
      absent: a.get(e.id) ?? 0,
      missingOut: m.get(e.id) ?? 0,
      pending: (r.get(e.id) ?? 0) + (l.get(e.id) ?? 0),
    }))
    .filter((row) => row.absent + row.missingOut + row.pending > 0)
    .sort((x, y) => (y.absent + y.missingOut + y.pending) - (x.absent + x.missingOut + x.pending));
}

export interface ClosingDetail {
  employee: { id: string; name: string; arabicName: string | null; code: string; jobTitle: string | null; branch: string | null };
  absentDays: string[];
  missingOut: Array<{ date: string; clockIn: string | null; pendingFix: boolean }>;
  requests: InboxItem[];
  leaveTypes: Array<{ id: string; name: string; nameAr: string | null }>;
  canConvertToLeave: boolean;
  canMarkDayOff: boolean;
}

export async function closingDetail(actor: ManagerActor, scopes: ManagerScopes, employeeId: string, year: number, month: number): Promise<ClosingDetail | null> {
  const { companyId } = actor;
  const e = await db.employee.findFirst({
    where: { id: employeeId, companyId, deletedAt: null },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branchId: true, departmentId: true, divisionId: true, branch: { select: { name: true } } },
  });
  if (!e || e.id === actor.employeeId || !inScope(scopes.overtime, e)) return null;
  const { start, end } = await payrollPeriod(companyId, year, month);
  const todayKey = dayKeyFromYmd(tenantToday(await getCompanyTimeZone(companyId)).ymd);
  const [absent, missing, pendingFixes, leaveTypes, inbox] = await Promise.all([
    db.attendanceDay.findMany({ where: { companyId, employeeId, date: { gte: start, lte: end }, status: "ABSENT" }, select: { date: true }, orderBy: { date: "asc" } }),
    db.attendanceDay.findMany({
      where: { companyId, employeeId, date: { gte: start, lte: end, lt: todayKey }, OR: [{ status: "MISSING_CLOCK_OUT" }, { actualClockIn: { not: null }, actualClockOut: null }] },
      select: { date: true, actualClockIn: true },
      orderBy: { date: "asc" },
    }),
    db.approvalRequest.findMany({ where: { companyId, employeeId, status: "PENDING", type: { in: ["MANUAL_CLOCK_OUT", "MISSING_CLOCK_OUT"] } }, select: { date: true } }),
    db.leaveType.findMany({ where: { companyId, active: true }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
    managerInbox(actor, scopes),
  ]);
  const fixDays = new Set(pendingFixes.map((p) => p.date?.getTime()));
  return {
    employee: { id: e.id, name: e.fullName, arabicName: e.arabicName, code: e.employeeCode, jobTitle: e.jobTitle, branch: e.branch?.name ?? null },
    absentDays: absent.map((d) => ymdFromDayKey(d.date)),
    missingOut: missing.map((d) => ({ date: ymdFromDayKey(d.date), clockIn: d.actualClockIn?.toISOString() ?? null, pendingFix: fixDays.has(d.date.getTime()) })),
    requests: inbox.filter((item) => item.employee.id === employeeId),
    leaveTypes: leaveTypes.map((t) => ({ id: t.id, name: t.name, nameAr: leaveTypeArabicName(t) })),
    canConvertToLeave: inScope(scopes.leave, e),
    canMarkDayOff: inScope(scopes.swaps, e),
  };
}

export type AbsenceAction = { mode: "LEAVE"; leaveTypeId: string } | { mode: "DAY_OFF" };

/** Turns absent days into an approved leave (one day each) or a day off. Returns per-day results. */
export async function settleAbsences(actor: ManagerActor, scopes: ManagerScopes, employeeId: string, dates: string[], how: AbsenceAction) {
  const { companyId } = actor;
  const e = await db.employee.findFirst({ where: { id: employeeId, companyId, deletedAt: null }, select: { id: true, branchId: true, departmentId: true, divisionId: true, userId: true } });
  if (!e || e.id === actor.employeeId || !inScope(scopes.overtime, e)) return { ok: false as const, error: "OUT_OF_SCOPE" };
  const unique = [...new Set(dates)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 62);
  const days = await db.attendanceDay.findMany({ where: { companyId, employeeId, status: "ABSENT", date: { in: unique.map(dayKeyFromYmd) } }, select: { date: true } });
  const absentYmds = new Set(days.map((d) => ymdFromDayKey(d.date)));
  const results: Array<{ date: string; ok: boolean; error?: string }> = [];
  const timeZone = await getCompanyTimeZone(companyId);

  if (how.mode === "DAY_OFF") {
    const allowed = await evaluatePermission({ companyId, userId: actor.userId, legacyRole: actor.role, permission: "schedules.manage", scope: { branchId: e.branchId, departmentId: e.departmentId, targetUserId: e.userId } });
    if (!allowed.allowed) return { ok: false as const, error: "OUT_OF_SCOPE" };
    for (const ymd of unique) {
      if (!absentYmds.has(ymd)) { results.push({ date: ymd, ok: false, error: "NOT_ABSENT" }); continue; }
      const key = dayKeyFromYmd(ymd);
      await db.schedule.updateMany({ where: { companyId, employeeId, date: key }, data: { status: "OFF", notes: "Day off (month closing)" } });
      await recalculateAttendanceDay({ employeeId, date: key, timeZone });
      results.push({ date: ymd, ok: true });
    }
  } else {
    const legacy = { tenantId: companyId, userId: actor.userId, role: actor.role, email: actor.email };
    for (const ymd of unique) {
      if (!absentYmds.has(ymd)) { results.push({ date: ymd, ok: false, error: "NOT_ABSENT" }); continue; }
      const created = await createLeaveRequest({ companyId, employeeId, leaveTypeId: how.leaveTypeId, startYmd: ymd, endYmd: ymd, reason: "Absence settled at month closing", requestedById: actor.userId, allowMissingDocument: true });
      if (!created.ok) { results.push({ date: ymd, ok: false, error: created.code }); continue; }
      const approved = await approveLeaveRequest(legacy, created.request.id);
      if (!approved.ok) {
        // Leave the request for the website rather than a half-done day.
        await db.leaveRequest.updateMany({ where: { id: created.request.id, status: "PENDING" }, data: { status: "CANCELLED" } });
        results.push({ date: ymd, ok: false, error: approved.error.includes("balance") ? "INSUFFICIENT_LEAVE_BALANCE" : "OUT_OF_SCOPE" });
        continue;
      }
      results.push({ date: ymd, ok: true });
    }
  }
  await logTenantEvent({ companyId, actorId: actor.userId, actorEmail: actor.email, action: "ATTENDANCE_ABSENCE_SETTLED", entityType: "Employee", entityId: employeeId, reason: `Month closing: ${how.mode} for ${results.filter((r) => r.ok).length} day(s)` });
  return { ok: true as const, results };
}
