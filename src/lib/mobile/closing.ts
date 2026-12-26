/**
 * Month closing for managers (staff app): who on the team still has open
 * issues this month (absences, missing clock-outs, requests waiting), and
 * handling them before payroll: each absent day becomes a weekly rest day, a
 * leave, an absence with or without permission, or a day they did work, and
 * requests are decided through the usual decision functions.
 */
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { notifyRequestDecided } from "@/lib/notifications/request-events";
import { recordAbsences } from "@/lib/attendance/record-absences";
import { loadRestAllowance, type RestAllowance } from "@/lib/attendance/rest-days";
import { employeeLoginUserIds, syncAutoOvertimeRequest } from "@/lib/attendance/overtime-requests";
import { guardPayrollWrite } from "@/lib/hr/payroll-guard";
import { manualPunchInstant } from "@/lib/attendance/clock-rules";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { leaveTypeArabicName } from "@/lib/hr/leave-rules";
import { addDaysYmd, dayKeyFromYmd, isYmd, tenantToday, ymdFromDayKey, zonedDateTime } from "@/lib/time/tenant-time";
import { payrollMonthOf, payrollPeriod, type PayrollPeriod } from "@/lib/hr/payroll-period";
import { payableEmployeesWhere } from "@/lib/hr/payable-employees";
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
  await recordAbsences(companyId);
  const { start, end } = await payrollPeriod(companyId, year, month);
  const todayKey = dayKeyFromYmd(tenantToday(await getCompanyTimeZone(companyId)).ymd);
  const [linkedUser, linkedEmployees] = await Promise.all([db.user.findFirst({ where: { companyId, id: actor.userId }, select: { employeeId: true } }), db.employee.findMany({ where: { companyId, userId: actor.userId }, select: { id: true } })]);
  const ownIds = [...new Set([actor.employeeId, linkedUser?.employeeId, ...linkedEmployees.map(e=>e.id)].filter((id):id is string=>Boolean(id)))];
  const employees = await db.employee.findMany({
    // Exactly the employees payroll would pay, including workers who left during
    // the period. Intersect the payroll predicate, manager scope and optional branch.
    where: { AND: [payableEmployeesWhere(companyId, { start, end }), ...(ownIds.length ? [{ id: { notIn: ownIds } }] : []), scopeWhere(scope), ...(branchId ? [{ branchId }] : [])] },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branchId: true, departmentId: true, divisionId: true, branch: { select: { name: true } } },
    take: 5000,
  });
  const ids = employees.map((e) => e.id);
  // Attendance permission is not an entitlement to know another department's leave requests.
  const leaveIds = hasTeam(scopes.leave) ? employees.filter(e => inScope(scopes.leave, e)).map(e => e.id) : [];
  if (ids.length === 0) return [];
  const [absent, missing, requests, leaves] = await Promise.all([
    db.attendanceDay.groupBy({ by: ["employeeId"], where: { companyId, employeeId: { in: ids }, date: { gte: start, lte: end }, status: "ABSENT" }, _count: true }),
    db.attendanceDay.groupBy({
      by: ["employeeId"],
      where: { companyId, employeeId: { in: ids }, date: { gte: start, lte: end, lt: todayKey }, OR: [{ status: "MISSING_CLOCK_OUT" }, { actualClockIn: { not: null }, actualClockOut: null }] },
      _count: true,
    }),
    db.approvalRequest.groupBy({ by: ["employeeId"], where: { companyId, employeeId: { in: ids }, status: "PENDING", type: { in: [...ISSUE_TYPES] }, date: { gte: start, lte: end } }, _count: true }),
    leaveIds.length
      ? db.leaveRequest.groupBy({ by: ["employeeId"], where: { companyId, employeeId: { in: leaveIds }, status: "PENDING", startDate: { lte: end }, endDate: { gte: start } }, _count: true })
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

/** Month closing is not the general manager inbox. Leave may span the period boundary. */
export function closingRequestInPeriod(item: Pick<InboxItem, "kind" | "date" | "endDate">, start: Date, end: Date): boolean {
  if (!["OVERTIME", "CLOCK_FIX", "LEAVE"].includes(item.kind) || !item.date) return false;
  return item.date <= ymdFromDayKey(end) && (item.endDate ?? item.date) >= ymdFromDayKey(start);
}

export interface ClosingDetail {
  employee: { id: string; name: string; arabicName: string | null; code: string; jobTitle: string | null; branch: string | null };
  absentDays: string[];
  /** The same days, with what was decided: with permission, without, or null when nobody looked yet. */
  absences: Array<{ date: string; kind: string | null }>;
  rest: RestAllowance;
  /** Rest days given here, which can be taken back. */
  restDays: string[];
  missingOut: Array<{ date: string; clockIn: string | null; pendingFix: boolean }>;
  requests: InboxItem[];
  leaveTypes: Array<{ id: string; name: string; nameAr: string | null }>;
  canConvertToLeave: boolean;
  canMarkDayOff: boolean;
}

export async function closingDetail(actor: ManagerActor, scopes: ManagerScopes, employeeId: string, year: number, month: number): Promise<ClosingDetail | null> {
  const { companyId } = actor;
  const { start, end } = await payrollPeriod(companyId, year, month);
  const e = await db.employee.findFirst({
    where: { AND: [payableEmployeesWhere(companyId, { start, end }), { id: employeeId }] },
    select: { id: true, userId: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branchId: true, departmentId: true, divisionId: true, branch: { select: { name: true } } },
  });
  if (!e || e.id === actor.employeeId || e.userId === actor.userId || !inScope(scopes.overtime, e) || (await employeeLoginUserIds(companyId, e.id, e.userId)).includes(actor.userId)) return null;
  const todayKey = dayKeyFromYmd(tenantToday(await getCompanyTimeZone(companyId)).ymd);
  const [rest, restDays, absent, missing, pendingFixes, leaveTypes, inbox] = await Promise.all([
    loadRestAllowance(companyId, employeeId, { start, end }),
    db.schedule.findMany({ where: { companyId, employeeId, date: { gte: start, lte: end }, status: "OFF", notes: REST_NOTE }, select: { date: true }, orderBy: { date: "asc" } }),
    db.attendanceDay.findMany({ where: { companyId, employeeId, date: { gte: start, lte: end }, status: "ABSENT" }, select: { date: true, absenceKind: true }, orderBy: { date: "asc" } }),
    db.attendanceDay.findMany({
      where: { companyId, employeeId, date: { gte: start, lte: end, lt: todayKey }, OR: [{ status: "MISSING_CLOCK_OUT" }, { actualClockIn: { not: null }, actualClockOut: null }] },
      select: { date: true, actualClockIn: true },
      orderBy: { date: "asc" },
    }),
    db.approvalRequest.findMany({ where: { companyId, employeeId, status: "PENDING", type: { in: ["MANUAL_CLOCK_OUT", "MISSING_CLOCK_OUT"] } }, select: { date: true } }),
    db.leaveType.findMany({ where: { companyId, active: true, paid: true, annualAllowanceDays: { gt: 0 }, requiresDocument: false }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
    managerInbox(actor, scopes),
  ]);
  const fixDays = new Set(pendingFixes.map((p) => p.date?.getTime()));
  return {
    employee: { id: e.id, name: e.fullName, arabicName: e.arabicName, code: e.employeeCode, jobTitle: e.jobTitle, branch: e.branch?.name ?? null },
    absentDays: absent.map((d) => ymdFromDayKey(d.date)),
    absences: absent.map((d) => ({ date: ymdFromDayKey(d.date), kind: d.absenceKind })),
    rest,
    restDays: restDays.map((d) => ymdFromDayKey(d.date)),
    missingOut: missing.map((d) => ({ date: ymdFromDayKey(d.date), clockIn: d.actualClockIn?.toISOString() ?? null, pendingFix: fixDays.has(d.date.getTime()) })),
    // Only date-bearing attendance/leave decisions overlapping this payroll period.
    // Other requests remain available from the normal manager inbox.
    requests: inbox.filter((item) => item.employee.id === employeeId && closingRequestInPeriod(item, start, end)),
    leaveTypes: leaveTypes.map((t) => ({ id: t.id, name: t.name, nameAr: leaveTypeArabicName(t) })),
    canConvertToLeave: inScope(scopes.leave, e),
    canMarkDayOff: true,
  };
}

export type AbsenceAction =
  | { mode: "LEAVE"; leaveTypeId: string }
  /** Their weekly rest, while the month still has some left. */
  | { mode: "DAY_OFF" }
  /** Still absent: with permission loses the day only, without also takes the company's penalty. */
  | { mode: "EXCUSED" }
  | { mode: "UNEXCUSED" }
  /** They did come (phone or network trouble), or were sent on a mission. */
  | { mode: "PRESENT"; clockIn: string; clockOut: string; reason: string; mission: boolean }
  /** They clocked in and never out: the manager says when they left. */
  | { mode: "CLOCK_OUT"; clockOut: string; reason: string }
  /** A rest day given by mistake goes back to an absence. */
  | { mode: "UNDO_DAY_OFF" };

export type AbsenceError = "NOT_ABSENT" | "PAYROLL_BUSY" | "PERIOD_CLOSED" | "NO_REST_LEFT" | "INSUFFICIENT_LEAVE_BALANCE" | "TIME_IN_FUTURE" | "TOO_LONG" | "HAS_PUNCHES" | "REQUEST_WAITING" | "OUT_OF_SCOPE";

/** On the schedule row that holds a rest day given here. */
const REST_NOTE = "Day off (month closing)";
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The payroll period each of these dates falls in, and whether its payroll was already approved. */
async function periodsOf(companyId: string, ymds: string[], timeZone: string) {
  const known: Array<PayrollPeriod & { closed: boolean }> = [];
  const result = new Map<string, PayrollPeriod & { closed: boolean }>();
  for (const ymd of ymds) {
    const key = dayKeyFromYmd(ymd);
    let period = known.find((p) => p.start <= key && p.end >= key);
    if (!period) {
      const { year, month } = await payrollMonthOf(companyId, zonedDateTime(ymd, "12:00", timeZone));
      const [found, run] = await Promise.all([
        payrollPeriod(companyId, year, month),
        db.payrollRun.findFirst({ where: { companyId, year, month, status: { in: ["APPROVED", "LOCKED"] } }, select: { id: true } }),
      ]);
      period = { ...found, closed: Boolean(run) };
      known.push(period);
    }
    result.set(ymd, period);
  }
  return result;
}

/** Decides absent days of one team member. Returns a result per day. */
export async function settleAbsences(actor: ManagerActor, scopes: ManagerScopes, employeeId: string, dates: string[], how: AbsenceAction) {
  const { companyId } = actor;
  const e = await db.employee.findFirst({ where: { id: employeeId, companyId, deletedAt: null }, select: { id: true, branchId: true, departmentId: true, divisionId: true, userId: true } });
  if (!e || e.id === actor.employeeId || e.userId === actor.userId || !inScope(scopes.overtime, e) || (await employeeLoginUserIds(companyId, e.id, e.userId)).includes(actor.userId)) return { ok: false as const, error: "OUT_OF_SCOPE" };
  if (how.mode === "LEAVE" && (!hasTeam(scopes.leave) || !inScope(scopes.leave, e))) return { ok: false as const, error: "OUT_OF_SCOPE" };
  if (how.mode === "PRESENT" && (!HHMM.test(how.clockIn) || !HHMM.test(how.clockOut) || how.clockIn === how.clockOut || how.reason.trim().length < 3)) return { ok: false as const, error: "INVALID_REQUEST" };
  if (how.mode === "CLOCK_OUT" && (!HHMM.test(how.clockOut) || how.reason.trim().length < 3)) return { ok: false as const, error: "INVALID_REQUEST" };
  if (dates.length < 1 || dates.length > 62 || dates.some(date => !isYmd(date))) return { ok: false as const, error: "INVALID_REQUEST" };
  const unique = [...new Set(dates)].sort();
  const timeZone = await getCompanyTimeZone(companyId);
  const periods = await periodsOf(companyId, unique, timeZone);
  const results: Array<{ date: string; ok: boolean; error?: AbsenceError }> = [];

  for (const ymd of unique) {
    const error = await settleDay(ymd);
    results.push(error ? { date: ymd, ok: false, error } : { date: ymd, ok: true });
  }

  async function settleDay(ymd: string): Promise<AbsenceError | null> {
    const date = dayKeyFromYmd(ymd);
    const day = { companyId_employeeId_date: { companyId, employeeId, date } };
    const absent = { companyId, employeeId, date, status: "ABSENT" as const, actualClockIn: null, actualClockOut: null };

    if (how.mode === "UNDO_DAY_OFF") {
      return db.$transaction(async tx => {
        const payroll = await guardPayrollWrite(tx, companyId, date, date);
        if (payroll) return payroll;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rest:${employeeId}`}))`;
        const back = await tx.schedule.findFirst({ where: { companyId, employeeId, date, status: "OFF", notes: REST_NOTE }, select: { id: true, shiftPolicyId: true } });
        if (!back) return "NOT_ABSENT" as const;
        if (back.shiftPolicyId) await tx.schedule.update({ where: { id: back.id }, data: { status: "ABSENT", notes: null } });
        else await tx.schedule.delete({ where: { id: back.id } });
        await tx.attendanceDay.updateMany({ where: { companyId, employeeId, date, status: "OFF" }, data: { status: "ABSENT", exceptionFlags: JSON.stringify(["ABSENT"]) } });
        return null;
      }, { isolationLevel: "ReadCommitted", timeout: 15_000 });
    }
    if (how.mode === "EXCUSED" || how.mode === "UNEXCUSED") {
      return db.$transaction(async tx => {
        const payroll = await guardPayrollWrite(tx, companyId, date, date);
        if (payroll) return payroll;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rest:${employeeId}`}))`;
        const { count } = await tx.attendanceDay.updateMany({ where: absent, data: { absenceKind: how.mode as "EXCUSED" | "UNEXCUSED" } });
        return count === 1 ? null : "NOT_ABSENT" as const;
      }, { isolationLevel: "ReadCommitted", timeout: 15_000 });
    }
    if (how.mode === "CLOCK_OUT") return closeOpenDay(ymd, how.clockOut, how.reason.trim().slice(0, 300));
    if (how.mode === "DAY_OFF") {
      return db.$transaction(async (tx) => {
        const payroll = await guardPayrollWrite(tx, companyId, date, date);
        if (payroll) return payroll;
        // One at a time per employee, so two managers cannot both take the last rest day.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rest:${employeeId}`}))`;
        if (!(await tx.attendanceDay.findFirst({ where: absent, select: { id: true } }))) return "NOT_ABSENT" as const;
        if ((await loadRestAllowance(companyId, employeeId, periods.get(ymd)!, tx)).left < 1) return "NO_REST_LEFT" as const;
        const claimed = await tx.attendanceDay.updateMany({ where: absent, data: { status: "OFF", exceptionFlags: null, absenceKind: null } });
        if (claimed.count !== 1) return "NOT_ABSENT" as const;
        await tx.schedule.upsert({ where: day, update: { status: "OFF", notes: REST_NOTE }, create: { companyId, employeeId, branchId: e!.branchId, date, status: "OFF", notes: REST_NOTE } });
        return null;
      }, { isolationLevel: "ReadCommitted", timeout: 15_000 });
    }
    if (how.mode === "LEAVE") {
      const created = await createLeaveRequest({ companyId, employeeId, leaveTypeId: how.leaveTypeId, startYmd: ymd, endYmd: ymd, reason: "Absence settled at month closing", requestedById: actor.userId }, { settleAbsentDay: true });
      if (!created.ok) return created.code === "INSUFFICIENT_LEAVE_BALANCE" ? "INSUFFICIENT_LEAVE_BALANCE" : created.code === "PERIOD_CLOSED" ? "PERIOD_CLOSED" : created.code === "PAYROLL_BUSY" ? "PAYROLL_BUSY" : "NOT_ABSENT";
      await logTenantEvent({ companyId, actorId: actor.userId, actorEmail: actor.email, action: "LEAVE_REQUEST_APPROVED", entityType: "LeaveRequest", entityId: created.request.id, reason: "Absence settled at month closing" });
      await notifyRequestDecided({ companyId, employeeId, kind: "LEAVE", approved: true, facts: { date: ymd, endDate: ymd, days: 1 } });
      return null;
    }

    const clockIn = zonedDateTime(ymd, how.clockIn, timeZone);
    // Out at or before in: the next morning.
    const clockOut = zonedDateTime(how.clockOut <= how.clockIn ? addDaysYmd(ymd, 1) : ymd, how.clockOut, timeZone);
    if (clockOut > new Date()) return "TIME_IN_FUTURE";
    const settings = await db.companySettings.findUnique({ where: { companyId }, select: { maxShiftMinutes: true } });
    if (clockOut.getTime() - clockIn.getTime() > (settings?.maxShiftMinutes ?? 960) * 60_000) return "TOO_LONG";
    const reason = how.reason.trim().slice(0, 300);
    const outcome = await db.$transaction(async (tx) => {
      const payroll = await guardPayrollWrite(tx, companyId, date, date);
      if (payroll) return payroll;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rest:${employeeId}`}))`;
      // The absence is claimed first, so two managers cannot both record the day.
      const claimed = await tx.attendanceDay.updateMany({ where: absent, data: { status: "PENDING_APPROVAL" } });
      if (claimed.count !== 1) return "NOT_ABSENT" as const;
      if (await tx.punch.findFirst({ where: { companyId, employeeId, status: { not: "REJECTED" }, timestamp: { gte: clockIn, lte: clockOut } }, select: { id: true } })) throw new Error("HAS_PUNCHES");
      const schedule = await tx.schedule.findUnique({ where: day, select: { id: true, branchId: true } });
      if (schedule) await tx.schedule.update({ where: { id: schedule.id }, data: { status: "SCHEDULED" } });
      let missionId: string | null = null;
      if (how.mode === "PRESENT" && how.mission) {
        const covered = await tx.missionRequest.findFirst({ where: { companyId, employeeId, status: "APPROVED", date: { lte: date }, OR: [{ endDate: null, date }, { endDate: { gte: date } }] }, select: { id: true } });
        missionId = covered?.id ?? (await tx.missionRequest.create({ data: { companyId, employeeId, date, reason, status: "APPROVED", requestedById: actor.userId, decidedById: actor.userId, decidedAt: new Date() }, select: { id: true } })).id;
      }
      await tx.punch.createMany({ data: ([["CLOCK_IN", clockIn], ["CLOCK_OUT", clockOut]] as const).map(([type, timestamp]) => ({
        companyId, employeeId, branchId: schedule?.branchId ?? e!.branchId, scheduleId: schedule?.id ?? null, type, timestamp, insideGeofence: true, source: "MANAGER" as const, status: "ACCEPTED" as const,
        missionId, recordedById: actor.userId, deviceInfo: JSON.stringify({ platform: "MANAGER", recordedById: actor.userId, reason }), userAgent: "closing",
      })) });
      return await recalculateAttendanceDay({ employeeId, date, timeZone }, tx);
    }, { isolationLevel: "ReadCommitted", timeout: 30_000 }).catch((failure: Error) => { if (failure.message === "HAS_PUNCHES") return "HAS_PUNCHES" as const; throw failure; });
    if (typeof outcome === "string") return outcome;
    await syncAutoOvertimeRequest(outcome).catch(error => console.error("[attendance] overtime request sync failed", error));
    return null;
  }

  /** Same instant and limits as the employee's own "I forgot to clock out". */
  async function closeOpenDay(ymd: string, hm: string, reason: string): Promise<AbsenceError | null> {
    const date = dayKeyFromYmd(ymd);
    const settings = await db.companySettings.findUnique({ where: { companyId }, select: { maxShiftMinutes: true } });
    const outcome = await db.$transaction(async (tx) => {
      const payroll = await guardPayrollWrite(tx, companyId, date, date);
      if (payroll) return payroll;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rest:${employeeId}`}))`;
      // One at a time per employee, so two managers cannot both add the clock-out.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`clock-out:${employeeId}`}))`;
      if (await tx.approvalRequest.findFirst({ where: { companyId, employeeId, date, type: { in: ["MANUAL_CLOCK_OUT", "MISSING_CLOCK_OUT"] }, status: "PENDING" }, select: { id: true } })) return "REQUEST_WAITING" as const;
      const open = await tx.attendanceDay.findFirst({ where: { companyId, employeeId, date, actualClockIn: { not: null }, actualClockOut: null }, select: { actualClockIn: true } });
      if (!open?.actualClockIn) return "NOT_ABSENT" as const;
      const at = manualPunchInstant({ type: "CLOCK_OUT", ymd, hm, timeZone, reference: open.actualClockIn });
      const longest = (settings?.maxShiftMinutes ?? 960) * 60_000;
      if (at <= open.actualClockIn || at.getTime() - open.actualClockIn.getTime() > longest) return "TOO_LONG" as const;
      if (at > new Date()) return "TIME_IN_FUTURE" as const;
      if (await tx.punch.findFirst({ where: { companyId, employeeId, status: { not: "REJECTED" }, timestamp: { gt: open.actualClockIn, lte: at } }, select: { id: true } })) return "HAS_PUNCHES" as const;
      // The day itself is worked out again after this lock, so another manager's clock-out is looked for among the punches.
      const next = await tx.punch.findFirst({ where: { companyId, employeeId, status: { not: "REJECTED" }, timestamp: { gt: open.actualClockIn, lte: new Date(open.actualClockIn.getTime() + longest) } }, orderBy: { timestamp: "asc" }, select: { type: true } });
      if (next?.type === "CLOCK_OUT") return "HAS_PUNCHES" as const;
      const schedule = await tx.schedule.findUnique({ where: { companyId_employeeId_date: { companyId, employeeId, date } }, select: { id: true, branchId: true } });
      // A day known only from its record has no clock-in punch to recalculate from; it gets one too.
      const hasClockIn = await tx.punch.findFirst({ where: { companyId, employeeId, type: "CLOCK_IN", status: "ACCEPTED", timestamp: open.actualClockIn }, select: { id: true } });
      await tx.punch.createMany({ data: ([...(hasClockIn ? [] : [["CLOCK_IN", open.actualClockIn] as const]), ["CLOCK_OUT", at] as const]).map(([type, timestamp]) => ({
        companyId, employeeId, branchId: schedule?.branchId ?? e!.branchId, scheduleId: schedule?.id ?? null, type, timestamp, insideGeofence: true, source: "MANAGER" as const, status: "ACCEPTED" as const,
        recordedById: actor.userId, deviceInfo: JSON.stringify({ platform: "MANAGER", recordedById: actor.userId, reason }), userAgent: "closing",
      })) });
      return await recalculateAttendanceDay({ employeeId, date, timeZone }, tx);
    }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
    if (typeof outcome === "string") return outcome;
    await syncAutoOvertimeRequest(outcome).catch(error => console.error("[attendance] overtime request sync failed", error));
    return null;
  }

  const done = results.filter((r) => r.ok).map((r) => r.date);
  if (done.length) {
    await logTenantEvent({
      companyId, actorId: actor.userId, actorEmail: actor.email, action: "ATTENDANCE_ABSENCE_SETTLED", entityType: "Employee", entityId: employeeId,
      reason: how.mode === "PRESENT" || how.mode === "CLOCK_OUT" ? how.reason.trim().slice(0, 300) : `${how.mode}: ${done.length} day(s)`,
      afterData: { ...how, dates: done },
    });
  }
  return { ok: true as const, results };
}
