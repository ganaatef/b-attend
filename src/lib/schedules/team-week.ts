/**
 * The team's week for the manager screens of the staff app: who works which
 * shift, setting or clearing a shift, and copying last week forward. Same
 * rules as the website's schedule form (own days off, overlaps, scope), and
 * from today on only, so planning never rewrites days already worked.
 */
import { db } from "@/lib/db";
import { evaluatePermission, getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { logTenantEvent } from "@/lib/auth/audit";
import { getManagedBranchIds } from "@/lib/hr/permissions";
import { loadHolidayYmds } from "@/lib/attendance/holidays";
import { hasOwnDaysOff, isWeeklyDayOff } from "@/lib/attendance/work-rules";
import { parseWeekendDays } from "@/lib/weekdays";
import { addDaysYmd, dayKeyFromYmd, isYmd, shiftInstants, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

type Actor = { companyId: string; userId: string; role: string; email: string; employeeId?: string };
export type SetShiftError = "INVALID_DATE" | "PAST_DAY" | "OUT_OF_SCOPE" | "NOT_FOUND" | "OWN_SCHEDULE" | "NO_BRANCH" | "DAY_OFF" | "OVERLAP" | "ON_LEAVE" | "ALREADY_WORKED";

const EMPLOYEE_SELECT = { id: true, userId: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branchId: true, departmentId: true, divisionId: true, weeklyDaysOff: true, branch: { select: { name: true } } } as const;

export async function teamWeek(actor: Actor, startYmd: string) {
  const scopes = await getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "schedules.manage" });
  if (!hasTeamAccess(scopes) || !isYmd(startYmd)) return null;
  const { companyId } = actor;
  const days = Array.from({ length: 7 }, (_, i) => addDaysYmd(startYmd, i));
  const today = tenantToday(await getCompanyTimeZone(companyId)).ymd;
  const [employees, policies, holidays] = await Promise.all([
    db.employee.findMany({ where: { companyId, deletedAt: null, status: "ACTIVE", ...teamEmployeeScopeWhere(scopes) }, select: EMPLOYEE_SELECT, orderBy: { fullName: "asc" }, take: 5000 }),
    db.shiftPolicy.findMany({ where: { companyId, status: "ACTIVE" }, select: { id: true, name: true, startTime: true, endTime: true }, orderBy: { startTime: "asc" } }),
    loadHolidayYmds(companyId, days[0], days[6]),
  ]);
  const ids = employees.map((e) => e.id);
  const range = { gte: dayKeyFromYmd(days[0]), lte: dayKeyFromYmd(days[6]) };
  const [schedules, leaves] = await Promise.all([
    db.schedule.findMany({ where: { companyId, employeeId: { in: ids }, date: range }, select: { employeeId: true, date: true, status: true, shiftPolicyId: true, expectedStart: true, expectedEnd: true, shiftPolicy: { select: { name: true } } } }),
    db.leaveRequest.findMany({ where: { companyId, employeeId: { in: ids }, status: "APPROVED", startDate: { lte: range.lte }, endDate: { gte: range.gte } }, select: { employeeId: true, startDate: true, endDate: true } }),
  ]);
  const byKey = new Map(schedules.map((s) => [`${s.employeeId}:${ymdFromDayKey(s.date)}`, s]));
  return {
    today,
    days: days.map((ymd) => ({ date: ymd, holiday: holidays.has(ymd), editable: ymd >= today })),
    policies,
    employees: employees.map((e) => ({
      id: e.id, name: e.arabicName || e.fullName, nameEn: e.fullName, code: e.employeeCode, jobTitle: e.jobTitle, branch: e.branch?.name ?? null,
      self: e.userId === actor.userId || e.id === actor.employeeId,
      days: days.map((ymd) => {
        const s = byKey.get(`${e.id}:${ymd}`);
        const onLeave = s?.status === "LEAVE" || leaves.some((l) => l.employeeId === e.id && ymdFromDayKey(l.startDate) <= ymd && ymdFromDayKey(l.endDate) >= ymd);
        const kind = onLeave ? "LEAVE" : s?.status === "SCHEDULED" ? "SHIFT" : hasOwnDaysOff(e) && isWeeklyDayOff(ymd, parseWeekendDays(e.weeklyDaysOff)) ? "DAY_OFF" : "NONE";
        return { date: ymd, kind, policyId: kind === "SHIFT" ? s!.shiftPolicyId : null, name: kind === "SHIFT" ? s!.shiftPolicy?.name ?? null : null, start: kind === "SHIFT" ? s!.expectedStart : null, end: kind === "SHIFT" ? s!.expectedEnd : null };
      }),
    })),
  };
}

/** Gives one employee a shift on one day, replaces it, or clears it (policyId null). */
export async function setTeamShift(actor: Actor, input: { employeeId: string; ymd: string; policyId: string | null }): Promise<{ ok: true } | { ok: false; error: SetShiftError }> {
  const { companyId } = actor;
  if (!isYmd(input.ymd)) return { ok: false, error: "INVALID_DATE" };
  const timeZone = await getCompanyTimeZone(companyId);
  if (input.ymd < tenantToday(timeZone).ymd) return { ok: false, error: "PAST_DAY" };
  const e = await db.employee.findFirst({ where: { id: input.employeeId, companyId, deletedAt: null, status: "ACTIVE" }, select: EMPLOYEE_SELECT });
  if (!e) return { ok: false, error: "NOT_FOUND" };
  if (e.userId === actor.userId || e.id === actor.employeeId) return { ok: false, error: "OWN_SCHEDULE" };
  const decision = await evaluatePermission({ companyId, userId: actor.userId, legacyRole: actor.role, permission: "schedules.manage", scope: { branchId: e.branchId, departmentId: e.departmentId, divisionId: e.divisionId, targetEmployeeId: e.id, targetUserId: e.userId } });
  if (!decision.allowed) return { ok: false, error: "OUT_OF_SCOPE" };
  if (decision.source === "legacy" && actor.role === "BRANCH_MANAGER" && !(e.branchId && (await getManagedBranchIds(actor.userId, companyId)).includes(e.branchId))) return { ok: false, error: "OUT_OF_SCOPE" };
  if (!e.branchId) return { ok: false, error: "NO_BRANCH" };

  const date = dayKeyFromYmd(input.ymd);
  const [existing, worked, approvedLeave] = await Promise.all([
    db.schedule.findUnique({ where: { companyId_employeeId_date: { companyId, employeeId: e.id, date } } }),
    db.attendanceDay.findFirst({ where: { companyId, employeeId: e.id, date, actualClockIn: { not: null } }, select: { id: true } }),
    // Approval can set attendance to LEAVE even when no schedule exists.
    db.leaveRequest.findFirst({ where: { companyId, employeeId: e.id, status: "APPROVED", startDate: { lte: date }, endDate: { gte: date } }, select: { id: true } }),
  ]);
  if (existing?.status === "LEAVE" || approvedLeave) return { ok: false, error: "ON_LEAVE" };
  if (worked) return { ok: false, error: "ALREADY_WORKED" };
  if (!input.policyId) {
    if (existing) await db.schedule.delete({ where: { id: existing.id } });
  } else {
    if (hasOwnDaysOff(e) && isWeeklyDayOff(input.ymd, parseWeekendDays(e.weeklyDaysOff))) return { ok: false, error: "DAY_OFF" };
    const policy = await db.shiftPolicy.findFirst({ where: { id: input.policyId, companyId, status: "ACTIVE" } });
    if (!policy) return { ok: false, error: "NOT_FOUND" };
    const { expectedStart, expectedEnd } = shiftInstants(input.ymd, policy.startTime, policy.endTime, timeZone);
    const overlap = await db.schedule.findFirst({ where: { companyId, employeeId: e.id, date: { not: date }, expectedStart: { lt: expectedEnd }, expectedEnd: { gt: expectedStart } }, select: { id: true } });
    if (overlap) return { ok: false, error: "OVERLAP" };
    const data = { branchId: e.branchId, shiftPolicyId: policy.id, expectedStart, expectedEnd, status: "SCHEDULED" as const };
    await db.schedule.upsert({ where: { companyId_employeeId_date: { companyId, employeeId: e.id, date } }, create: { companyId, employeeId: e.id, date, ...data }, update: data });
  }
  await logTenantEvent({ companyId, actorId: actor.userId, actorEmail: actor.email, action: input.policyId ? (existing ? "SCHEDULE_EDITED" : "SCHEDULE_CREATED") : "SCHEDULE_DELETED", entityType: "Schedule", entityId: existing?.id, reason: `${input.ymd} (staff app)`, afterData: { employeeId: e.id, policyId: input.policyId } });
  return { ok: true };
}

/** Repeats last week's shifts in the week starting `startYmd`; days already planned stay. */
export async function copyPreviousWeek(actor: Actor, startYmd: string): Promise<{ created: number; skipped: number } | null> {
  const [source, target] = await Promise.all([teamWeek(actor, addDaysYmd(startYmd, -7)), teamWeek(actor, startYmd)]);
  if (!source || !target) return null;
  let created = 0;
  let skipped = 0;
  for (const person of source.employees) {
    const next = target.employees.find((e) => e.id === person.id);
    if (!next || next.self) continue;
    for (let i = 0; i < 7; i++) {
      const policyId = person.days[i].policyId;
      if (!policyId) continue;
      if (next.days[i].kind !== "NONE" || !target.days[i].editable || target.days[i].holiday) { skipped++; continue; }
      if ((await setTeamShift(actor, { employeeId: person.id, ymd: target.days[i].date, policyId })).ok) created++;
      else skipped++;
    }
  }
  return { created, skipped };
}
