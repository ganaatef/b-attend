/**
 * Manager screens of the staff app: what the signed-in employee may manage
 * (from their roles and scopes, exactly as on the website), the requests
 * waiting for them, deciding them, and the employee file.
 *
 * Every decision goes through the same library function the website uses,
 * so scope, self-approval and double-decision rules stay identical.
 */
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { inboxApprovalScope, inboxDateWhere, inboxEmployeeSearch, compareInboxRows, type InboxFilter, type InboxCursor } from "@/lib/approvals/inbox-filters";
import { getPermissionAccessScopes, evaluatePermission, type PermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, scopeReaches, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { logTenantEvent } from "@/lib/auth/audit";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { decideOvertimeRequest } from "@/lib/attendance/overtime-decisions";
import { CLOCK_FIX_TYPES, decideClockFixRequest, resolveClockFix } from "@/lib/attendance/clock-fix-decisions";
import { decideDevice } from "@/lib/attendance/device-lock";
import { decideMission } from "@/lib/attendance/missions";
import { overtimeRequestPolicy } from "@/lib/attendance/overtime-requests";
import { decideShiftSwap, swapInScope } from "@/lib/schedules/shift-swaps";
import { WORKED_DURING_LEAVE, workedLeaveDays } from "@/lib/hr/worked-leave-days";
import { approveLeaveRequest, rejectLeaveRequest } from "@/lib/hr/leave-decisions";
import { leaveTypeArabicName } from "@/lib/hr/leave-rules";
import { PAYROLL_BUSY_MESSAGE } from "@/lib/hr/payroll-guard";
import { ADVANCE_MONTH_CLOSED_MESSAGE, decideSalaryAdvance } from "@/lib/hr/salary-advances";
import { defaultDeductMonth } from "@/lib/hr/salary-advance-rules";
import { tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { hasTeamScope, loadTaskScopes } from "@/lib/tasks/access";
import type { MobileEmployeeContext } from "@/lib/auth/mobile";

export type ManagerActor = { companyId: string; userId: string; role: string; email: string; /** Empty for a login with no employee record. */ employeeId: string };

export async function managerActor(context: MobileEmployeeContext): Promise<ManagerActor | null> {
  const user = await db.user.findFirst({ where: { id: context.user.id, companyId: context.employee.companyId }, select: { role: true } });
  if (!user) return null;
  return { companyId: context.employee.companyId, userId: context.user.id, role: user.role, email: context.user.email, employeeId: context.employee.id };
}

const PERMS = {
  overtime: "attendance.approve",
  leave: "leave.approve",
  swaps: "schedules.manage",
  advances: "payroll.manage",
  employees: "employees.view",
  sensitive: "employees.sensitive.view",
} as const;
type Area = keyof typeof PERMS;

export type ManagerScopes = Record<Area, PermissionAccessScopes>;

export async function managerScopes(actor: ManagerActor): Promise<ManagerScopes> {
  const entries = await Promise.all(
    (Object.keys(PERMS) as Area[]).map(async (area) => [
      area,
      await getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: PERMS[area] }),
    ] as const),
  );
  return Object.fromEntries(entries) as ManagerScopes;
}

/** Team scope only: a SELF scope does not make anyone a manager. */
export function hasTeam(scope: PermissionAccessScopes) {
  return hasTeamAccess(scope);
}

/** Payroll covers the whole company, so only a company-wide permission opens it, as on the website. */
export async function canSeePayroll(actor: ManagerActor): Promise<boolean> {
  const [permission, feature] = await Promise.all([
    evaluatePermission({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "payroll.view", scope: {} }),
    canUseHrFeature(actor.companyId, "hr_payroll"),
  ]);
  return permission.allowed && feature.allowed;
}

/** Which manager screens this login has. All false: not a manager. */
export async function managerAreas(actor: ManagerActor) {
  const scopes = await managerScopes(actor);
  const attendance = await getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "attendance.team.view" });
  const can = {
    overtime: hasTeam(scopes.overtime),
    leave: hasTeam(scopes.leave),
    advances: hasTeam(scopes.advances),
    swaps: hasTeam(scopes.swaps),
    employees: hasTeam(scopes.employees),
    tasks: false,
    // The team tab: today's attendance, the week's shifts, penalties.
    today: hasTeam(attendance),
    schedule: hasTeam(scopes.swaps),
    penalties: hasTeam(scopes.overtime),
    payroll: await canSeePayroll(actor),
  };
  // Tasks: anyone who may assign/review tasks (branch, department or directorate managers, HR, owner).
  const taskScopes = await loadTaskScopes(actor);
  can.tasks = hasTeamScope(taskScopes.manage);
  return { can, scopes, taskScopes };
}

export const inScope = scopeReaches;

/** Prisma filter for employees in a scope. */
export const scopeWhere = teamEmployeeScopeWhere;

export type InboxItem = {
  kind: "OVERTIME" | "LEAVE" | "ADVANCE" | "SWAP" | "CLOCK_FIX" | "MISSION" | "DEVICE";
  /** DEVICE: the new phone, and the one it would replace. */
  device?: { label: string | null; current: string | null };
  /** CLOCK_FIX: which punch and the time the employee asks for (HH:mm). */
  fix?: { type: string; time: string | null; at?: string | null; clockIn: string | null };
  id: string;
  employee: { id: string; name: string; arabicName: string | null; jobTitle: string | null };
  createdAt: string;
  /** Request branch at submission, which can differ from the employee\u0027s current branch. */
  branchId?: string | null;
  date: string | null;
  endDate?: string | null;
  minutes?: number | null;
  step?: number;
  days?: number;
  leaveType?: string | null;
  /** Arabic name of a built-in leave type (null for custom names). */
  leaveTypeAr?: string | null;
  /** Supporting document (e.g. medical certificate), viewable at /api/mobile/attachments/{id}. */
  document?: { id: string; mimeType: string } | null;
  amount?: number;
  currency?: string;
  reason: string | null;
  swap?: { colleague: string | null; exchange: boolean };
  /** OVERTIME: that day's punches and shift, so the decision needs no other screen. */
  day?: { clockIn: string | null; clockOut: string | null; shiftStart: string | null; shiftEnd: string | null };
  /** OVERTIME: approval steps in this company (1 or 2). */
  steps?: number;
  /** OVERTIME step 2: who approved first. */
  firstApprover?: string | null;
  location?: string | null;
  /** LEAVE: days inside it on which they clocked in (YYYY-MM-DD). */
  workedDays?: string[];
};

export async function managerInbox(actor: ManagerActor, scopes: ManagerScopes): Promise<InboxItem[]> {
  return (await managerInboxPage(actor, scopes)).items;
}

/** Optional globally sorted cursor page for web, preserving the existing mobile response shape. */
export async function managerInboxPage(actor: ManagerActor, scopes: ManagerScopes, filter: InboxFilter = {}): Promise<{ items: InboxItem[]; more: boolean; next?: InboxCursor }> {
  let more = false;
  const limit = filter.limit === undefined ? undefined : Math.min(100, Math.max(1, Math.floor(filter.limit) || 1));
  const take = (fallback: number) => (limit ?? fallback) + 1;
  const oldest = <T>(rows: T[], fallback: number): T[] => {
    if (rows.length > (limit ?? fallback)) more = true;
    return rows.slice(0, limit ?? fallback);
  };
  const companyId = actor.companyId;
  const [linkedUser, linkedEmployees] = await Promise.all([
    db.user.findFirst({ where: { companyId, id: actor.userId }, select: { employeeId: true } }),
    db.employee.findMany({ where: { companyId, userId: actor.userId }, select: { id: true } }),
  ]);
  const ownIds = [...new Set([actor.employeeId, linkedUser?.employeeId, ...linkedEmployees.map(e => e.id)].filter((id): id is string => Boolean(id)))];
  const baseEmployee: Prisma.EmployeeWhereInput = { companyId, deletedAt: null, id: { notIn: ownIds }, ...inboxEmployeeSearch(filter.query) };
  const requestByOthers = { OR: [{ requestedById: null }, { requestedById: { not: actor.userId } }] };
  const show = (kind: InboxItem["kind"]) => !filter.kind || filter.kind === kind;
  const whereDate = (kind: InboxItem["kind"]) => inboxDateWhere(filter, kind);
  const orderBy = [{ createdAt: "asc" as const }, { id: "asc" as const }];
  const people = new Map<string, { id: string; fullName: string; arabicName: string | null; jobTitle: string | null; branchId: string | null; departmentId: string | null; divisionId: string | null }>();
  const loadPeople = async (ids: string[]) => {
    const missing = ids.filter((id) => !people.has(id));
    if (missing.length === 0) return;
    const rows = await db.employee.findMany({
      where: { companyId, id: { in: missing } },
      select: { id: true, fullName: true, arabicName: true, jobTitle: true, branchId: true, departmentId: true, divisionId: true },
    });
    for (const row of rows) people.set(row.id, row);
  };
  const person = (id: string) => {
    const p = people.get(id);
    return { id, name: p?.fullName ?? "", arabicName: p?.arabicName ?? null, jobTitle: p?.jobTitle ?? null };
  };
  // Filtered in the query too, so a busy company's other branches never crowd out this manager's requests.
  const mine = (scope: PermissionAccessScopes) => ({ employee: { AND: [baseEmployee, scopeWhere(scope)] } });
  const notMine = (id: string) => !ownIds.includes(id);
  const items: InboxItem[] = [];

  if (show("OVERTIME") && hasTeam(scopes.overtime)) {
    const settings = await db.companySettings.findUnique({ where: { companyId }, select: { overtimeApprovalSteps: true, overtimeApproverLevel: true } });
    const policy = overtimeRequestPolicy(settings);
    const rows = oldest(await db.approvalRequest.findMany({ where: { companyId, type: "OVERTIME", status: "PENDING", AND: [{ employee: baseEmployee }, requestByOthers, inboxApprovalScope(scopes.overtime, policy.level), whereDate("OVERTIME"), ...(!scopes.overtime.tenant && policy.steps === 2 ? [{ approvalStep: { lt: 2 } }] : [])] }, orderBy, take: take(300) }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    const [otDays, approvers] = await Promise.all([
      rows.length ? db.attendanceDay.findMany({ where: { companyId, OR: rows.filter((r) => r.date).map((r) => ({ employeeId: r.employeeId, date: r.date! })) }, select: { employeeId: true, date: true, actualClockIn: true, actualClockOut: true, scheduledStart: true, scheduledEnd: true } }) : [],
      db.user.findMany({ where: { companyId, id: { in: rows.flatMap((r) => r.firstApprovedById ?? []) } }, select: { id: true, name: true } }),
    ]);
    const steps = policy.steps;
    for (const r of rows) {
      const p = people.get(r.employeeId);
      const d = otDays.find((x) => x.employeeId === r.employeeId && r.date && x.date.getTime() === r.date.getTime());
      if (!p || !notMine(r.employeeId) || !inScope(scopes.overtime, { id: p.id, branchId: r.branchId ?? p.branchId, departmentId: p.departmentId, divisionId: p.divisionId })) continue;
      // Step 2 waits for HR (tenant scope) only.
      if (steps === 2 && r.approvalStep >= 2 && !scopes.overtime.tenant) continue;
      items.push({ kind: "OVERTIME", id: r.id, branchId: r.branchId ?? p.branchId, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: r.date ? ymdFromDayKey(r.date) : null, minutes: r.firstApprovedMinutes ?? r.proposedMinutes, step: r.approvalStep, steps, reason: r.reason,
        firstApprover: approvers.find((u) => u.id === r.firstApprovedById)?.name ?? null,
        day: { clockIn: d?.actualClockIn?.toISOString() ?? null, clockOut: d?.actualClockOut?.toISOString() ?? null, shiftStart: d?.scheduledStart?.toISOString() ?? null, shiftEnd: d?.scheduledEnd?.toISOString() ?? null },
      });
    }
  }
  if (show("CLOCK_FIX") && hasTeam(scopes.overtime)) {
    const rows = oldest(await db.approvalRequest.findMany({ where: { companyId, type: { in: [...CLOCK_FIX_TYPES] }, status: "PENDING", AND: [{ employee: baseEmployee }, requestByOthers, inboxApprovalScope(scopes.overtime), whereDate("CLOCK_FIX")] }, orderBy, take: take(100) }), 100);
    await loadPeople(rows.map((r) => r.employeeId));
    const fixTimeZone = await getCompanyTimeZone(companyId);
    const days = rows.length
      ? await db.attendanceDay.findMany({ where: { companyId, OR: rows.filter((r) => r.date).map((r) => ({ employeeId: r.employeeId, date: r.date! })) }, select: { employeeId: true, date: true, actualClockIn: true } })
      : [];
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || r.requestedById === actor.userId || !inScope(scopes.overtime, { ...p, branchId: r.branchId ?? p.branchId })) continue;
      const resolved = await resolveClockFix({ companyId, request: r, timeZone: fixTimeZone });
      const day = days.find((d) => d.employeeId === r.employeeId && r.date && d.date.getTime() === r.date.getTime());
      items.push({
        kind: "CLOCK_FIX", id: r.id, branchId: r.branchId ?? p.branchId, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: r.date ? ymdFromDayKey(r.date) : null, reason: r.reason,
        fix: { type: r.type, time: resolved.hm, at: resolved.at?.toISOString() ?? null, clockIn: day?.actualClockIn?.toISOString() ?? null },
      });
    }
  }

  if (show("DEVICE") && hasTeam(scopes.overtime)) {
    const rows = oldest(await db.employeeDevice.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.overtime), AND: [whereDate("DEVICE")] }, orderBy, take: take(300) }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    const current = rows.length ? await db.employeeDevice.findMany({ where: { companyId, activeEmployee: { in: rows.map((r) => r.employeeId) } }, select: { employeeId: true, label: true } }) : [];
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.overtime, p)) continue;
      items.push({ kind: "DEVICE", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: null, reason: null, device: { label: r.label, current: current.find((c) => c.employeeId === r.employeeId)?.label ?? null } });
    }
  }

  if (show("MISSION") && hasTeam(scopes.overtime)) {
    const rows = oldest(await db.missionRequest.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.overtime), AND: [requestByOthers, whereDate("MISSION")] }, orderBy, take: take(300) }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || r.requestedById === actor.userId || !inScope(scopes.overtime, p)) continue;
      items.push({ kind: "MISSION", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: ymdFromDayKey(r.date), endDate: r.endDate ? ymdFromDayKey(r.endDate) : null, location: r.location, reason: r.reason });
    }
  }

  if (show("LEAVE") && hasTeam(scopes.leave)) {
    const rows = oldest(await db.leaveRequest.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.leave), AND: [whereDate("LEAVE")] }, include: { leaveType: { select: { name: true, code: true } }, attachment: { select: { id: true, mimeType: true } } }, orderBy, take: take(300) }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    const worked = await workedLeaveDays(companyId, rows);
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.leave, p)) continue;
      items.push({ kind: "LEAVE", id: r.id, workedDays: worked.get(r.id), employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: ymdFromDayKey(r.startDate), endDate: ymdFromDayKey(r.endDate), days: r.daysCount, leaveType: r.leaveType.name, leaveTypeAr: leaveTypeArabicName(r.leaveType), document: r.attachment, reason: r.reason });
    }
  }
  if (show("ADVANCE") && hasTeam(scopes.advances) && (await canUseHrFeature(companyId, "hr_advances")).allowed) {
    const rows = oldest(await db.salaryAdvance.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.advances), AND: [whereDate("ADVANCE")] }, orderBy, take: take(300) }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.advances, p)) continue;
      items.push({ kind: "ADVANCE", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: null, amount: r.amount, currency: r.currency, reason: r.reason });
    }
  }
  if (show("SWAP") && hasTeam(scopes.swaps)) {
    // No Prisma relation for requesterScheduleId; authorize via an explicit tenant join
    // before LIMIT, so requests from other branches cannot hide this manager's queue.
    const scoped = scopes.swaps;
    const conditions: Prisma.Sql[] = [Prisma.sql`r."companyId" = ${companyId}`, Prisma.sql`r.status = 'PENDING_MANAGER'`, Prisma.sql`e."deletedAt" IS NULL`];
    if (ownIds.length) conditions.push(Prisma.sql`r."requesterEmployeeId" NOT IN (${Prisma.join(ownIds)}) AND r."targetEmployeeId" NOT IN (${Prisma.join(ownIds)})`);
    if (!scoped.tenant) {
      const reach: Prisma.Sql[] = [];
      if (scoped.branchIds.length) reach.push(Prisma.sql`s."branchId" IN (${Prisma.join(scoped.branchIds)})`);
      if (scoped.employeeIds?.length) reach.push(Prisma.sql`r."requesterEmployeeId" IN (${Prisma.join(scoped.employeeIds)})`);
      conditions.push(reach.length ? Prisma.sql`(${Prisma.join(reach, " OR ")})` : Prisma.sql`FALSE`);
      if (scoped.superiorIds?.length) conditions.push(Prisma.sql`r."requesterEmployeeId" NOT IN (${Prisma.join(scoped.superiorIds)})`);
    }
    if (filter.from) conditions.push(Prisma.sql`r."createdAt" >= ${filter.from.toISOString().slice(0, -1)}::timestamp`);
    if (filter.until) conditions.push(Prisma.sql`r."createdAt" < ${filter.until.toISOString().slice(0, -1)}::timestamp`);
    if (filter.after) {
      const a = filter.after, instant = a.createdAt.slice(0, -1);
      conditions.push(Prisma.sql`(r."createdAt" > ${instant}::timestamp OR (r."createdAt" = ${instant}::timestamp AND ${"SWAP".localeCompare(a.kind) > 0 ? Prisma.sql`r.id >= ${a.id}` : Prisma.sql`r.id > ${a.id}`}))`);
    }
    const q = filter.query?.trim().slice(0, 80);
    if (q) {
      const pattern = "%" + q.replace(/[\\%_]/g, ch => "\\" + ch) + "%";
      conditions.push(Prisma.sql`(e."fullName" ILIKE ${pattern} OR e."arabicName" ILIKE ${pattern} OR e."employeeCode" ILIKE ${pattern})`);
    }
    const candidates = await db.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT r.id FROM "ShiftSwapRequest" r
      JOIN "Schedule" s ON s.id = r."requesterScheduleId" AND s."companyId" = r."companyId"
      JOIN "Employee" e ON e.id = r."requesterEmployeeId" AND e."companyId" = r."companyId"
      WHERE ${Prisma.join(conditions, " AND ")} ORDER BY r."createdAt", r.id LIMIT ${take(1000)}`);
    const rows = oldest(await db.shiftSwapRequest.findMany({ where: { companyId, status: "PENDING_MANAGER", id: { in: candidates.map(r => r.id) } }, orderBy }), 1000);
    const schedules = await db.schedule.findMany({ where: { companyId, id: { in: rows.map((r) => r.requesterScheduleId) } }, select: { id: true, branchId: true, date: true } });
    await loadPeople(rows.flatMap((r) => [r.requesterEmployeeId, r.targetEmployeeId]));
    for (const r of rows) {
      const shift = schedules.find((s) => s.id === r.requesterScheduleId);
      if (!shift || !notMine(r.requesterEmployeeId) || !notMine(r.targetEmployeeId)) continue;
      if (!swapInScope(scopes.swaps, shift.branchId, r.requesterEmployeeId)) continue;
      items.push({
        kind: "SWAP", id: r.id, branchId: shift.branchId, employee: person(r.requesterEmployeeId), createdAt: r.createdAt.toISOString(), date: ymdFromDayKey(shift.date), reason: r.reason,
        swap: { colleague: people.get(r.targetEmployeeId)?.fullName ?? null, exchange: Boolean(r.targetScheduleId) },
      });
    }
  }
  items.sort(compareInboxRows);
  if (limit !== undefined && items.length > limit) more = true;
  const page = limit === undefined ? items : items.slice(0, limit);
  const last = page.at(-1);
  return { items: page, more, ...(more && last && limit !== undefined ? { next: { createdAt: last.createdAt, id: last.id, kind: last.kind } } : {}) };
}

export type DecideInput = { kind: InboxItem["kind"]; id: string; approve: boolean; notes?: string | null; minutes?: number | null; /** LEAVE: the manager saw that they clocked in on some of its days. */ workedConfirmed?: boolean };

export async function managerDecide(actor: ManagerActor, input: DecideInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const notes = input.notes?.trim() || null;
  if (!input.approve && (!notes || notes.length < 3)) return { ok: false, error: "REASON_REQUIRED" };
  const legacy = { tenantId: actor.companyId, userId: actor.userId, role: actor.role, email: actor.email };
  switch (input.kind) {
    case "CLOCK_FIX": {
      const result = await decideClockFixRequest({ companyId: actor.companyId, actor: { userId: actor.userId, role: actor.role, email: actor.email }, requestId: input.id, approve: input.approve, notes });
      return result.ok ? { ok: true } : { ok: false, error: result.error };
    }
    case "DEVICE": {
      const result = await decideDevice({ companyId: actor.companyId, userId: actor.userId, role: actor.role, email: actor.email }, input.id, input.approve, notes);
      return result.ok ? { ok: true } : { ok: false, error: result.error };
    }
    case "MISSION": {
      const result = await decideMission({ companyId: actor.companyId, actor: { userId: actor.userId, role: actor.role, email: actor.email }, missionId: input.id, approve: input.approve, notes });
      return result.ok ? { ok: true } : { ok: false, error: result.error };
    }
    case "OVERTIME": {
      const result = await decideOvertimeRequest({ companyId: actor.companyId, actor: { userId: actor.userId, role: actor.role, email: actor.email }, requestId: input.id, decision: input.approve ? "APPROVED" : "REJECTED", notes, minutes: input.minutes ?? null });
      return result.ok ? { ok: true } : { ok: false, error: result.error };
    }
    case "SWAP": {
      const result = await decideShiftSwap({ companyId: actor.companyId, swapId: input.id, actor: { userId: actor.userId, role: actor.role, email: actor.email }, approve: input.approve, notes });
      return result.ok ? { ok: true } : { ok: false, error: result.error };
    }
    case "LEAVE": {
      const leave = await db.leaveRequest.findFirst({ where: { id: input.id, companyId: actor.companyId }, select: { employeeId: true } });
      if (!leave) return { ok: false, error: "NOT_FOUND" };
      if (leave.employeeId === actor.employeeId) return { ok: false, error: "OWN_REQUEST" };
      const result = input.approve ? await approveLeaveRequest(legacy, input.id, { workedConfirmed: input.workedConfirmed }) : await rejectLeaveRequest(legacy, input.id, notes ?? undefined);
      if (result.ok) return { ok: true };
      const map: Record<string, string> = { "Payroll is being reviewed or attendance is being saved. Refresh and try again.": "PAYROLL_BUSY", "Permission denied": "OUT_OF_SCOPE", "You cannot decide your own leave request": "OWN_REQUEST", "Payroll for these dates is approved or locked. Ask payroll to review it before changing attendance": "PERIOD_CLOSED", "Request is not pending": "NOT_PENDING", [WORKED_DURING_LEAVE]: "WORKED_DURING_LEAVE" };
      return { ok: false, error: map[result.error] ?? (result.error.includes("balance") ? "INSUFFICIENT_LEAVE_BALANCE" : "OUT_OF_SCOPE") };
    }
    case "ADVANCE": {
      const advance = await db.salaryAdvance.findFirst({
        where: { id: input.id, companyId: actor.companyId },
        include: { employee: { select: { branchId: true, departmentId: true, userId: true } } },
      });
      if (!advance) return { ok: false, error: "NOT_FOUND" };
      if (advance.employeeId === actor.employeeId && actor.role !== "COMPANY_OWNER") return { ok: false, error: "OWN_REQUEST" };
      const allowed = await evaluatePermission({
        companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "payroll.manage",
        scope: { branchId: advance.employee.branchId, departmentId: advance.employee.departmentId, targetUserId: advance.employee.userId },
      });
      if (!allowed.allowed) return { ok: false, error: "OUT_OF_SCOPE" };
      if (!(await canUseHrFeature(actor.companyId, "hr_advances")).allowed) return { ok: false, error: "OUT_OF_SCOPE" };
      const deductMonth = input.approve ? defaultDeductMonth(tenantToday(await getCompanyTimeZone(actor.companyId)).ymd) : null;
      const decided = await decideSalaryAdvance({ companyId: actor.companyId, advanceId: advance.id, decision: input.approve ? "APPROVED" : "REJECTED", decidedById: actor.userId, decisionNote: notes, deductMonth }).catch(error => {
        if (error instanceof Error && error.message === PAYROLL_BUSY_MESSAGE) return "PAYROLL_BUSY" as const;
        if (error instanceof Error && error.message === ADVANCE_MONTH_CLOSED_MESSAGE) return "ADVANCE_MONTH_CLOSED" as const;
        throw error;
      });
      if (decided === "PAYROLL_BUSY" || decided === "ADVANCE_MONTH_CLOSED") return { ok: false, error: decided };
      if (!decided) return { ok: false, error: "NOT_PENDING" };
      await logTenantEvent({
        companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email,
        action: input.approve ? "SALARY_ADVANCE_APPROVED" : "SALARY_ADVANCE_REJECTED", entityType: "SalaryAdvance", entityId: advance.id,
        reason: notes ?? `${advance.amount} ${advance.currency} (staff app)`,
      });
      return { ok: true };
    }
  }
}

export type HistoryItem = { id: string; kind: "OVERTIME" | "CLOCK_FIX" | "LEAVE" | "MISSION"; status: "APPROVED" | "REJECTED"; employee: { id: string; name: string; arabicName: string | null }; date: string | null; endDate: string | null; decidedAt: string; decidedBy: string | null; minutes: number | null; days: number | null; notes: string | null };

/** Decisions of the last 60 days on my team's requests, newest first. */
export async function managerHistory(actor: ManagerActor, scopes: ManagerScopes): Promise<HistoryItem[]> {
  const { companyId } = actor;
  const since = new Date(Date.now() - 60 * 86_400_000);
  const decided = { OR: [{ approvedAt: { gte: since } }, { rejectedAt: { gte: since } }], status: { in: ["APPROVED", "REJECTED"] as Array<"APPROVED" | "REJECTED"> } };
  const person = { select: { id: true, fullName: true, arabicName: true } };
  const team = (scope: PermissionAccessScopes) => ({ id: { not: actor.employeeId }, ...scopeWhere(scope) });
  const [requests, leaves, missions] = await Promise.all([
    hasTeam(scopes.overtime) ? db.approvalRequest.findMany({ where: { companyId, type: { in: ["OVERTIME", ...CLOCK_FIX_TYPES] }, employee: team(scopes.overtime), ...decided }, include: { employee: person }, orderBy: { updatedAt: "desc" }, take: 100 }) : [],
    hasTeam(scopes.leave) ? db.leaveRequest.findMany({ where: { companyId, employee: team(scopes.leave), ...decided }, include: { employee: person }, orderBy: { updatedAt: "desc" }, take: 100 }) : [],
    hasTeam(scopes.overtime) ? db.missionRequest.findMany({ where: { companyId, employee: team(scopes.overtime), decidedAt: { gte: since }, status: { in: ["APPROVED", "REJECTED"] } }, include: { employee: person }, orderBy: { decidedAt: "desc" }, take: 100 }) : [],
  ]);
  const deciders = await db.user.findMany({ where: { companyId, id: { in: [...requests.flatMap((r) => r.approvedById ?? r.rejectedById ?? []), ...leaves.flatMap((r) => r.approvedById ?? r.rejectedById ?? []), ...missions.flatMap((r) => r.decidedById ?? [])] } }, select: { id: true, name: true } });
  const by = (id: string | null) => deciders.find((u) => u.id === id)?.name ?? null;
  const who = (e: { id: string; fullName: string; arabicName: string | null }) => ({ id: e.id, name: e.fullName, arabicName: e.arabicName });
  const items: HistoryItem[] = [
    ...requests.map((r) => ({ id: r.id, kind: r.type === "OVERTIME" ? "OVERTIME" as const : "CLOCK_FIX" as const, status: r.status as "APPROVED" | "REJECTED", employee: who(r.employee), date: r.date ? ymdFromDayKey(r.date) : null, endDate: null, decidedAt: (r.approvedAt ?? r.rejectedAt)!.toISOString(), decidedBy: by(r.approvedById ?? r.rejectedById), minutes: r.type === "OVERTIME" ? r.approvedMinutes ?? r.proposedMinutes : null, days: null, notes: r.managerNotes })),
    ...leaves.map((r) => ({ id: r.id, kind: "LEAVE" as const, status: r.status as "APPROVED" | "REJECTED", employee: who(r.employee), date: ymdFromDayKey(r.startDate), endDate: ymdFromDayKey(r.endDate), decidedAt: (r.approvedAt ?? r.rejectedAt)!.toISOString(), decidedBy: by(r.approvedById ?? r.rejectedById), minutes: null, days: r.daysCount, notes: r.managerNotes })),
    ...missions.map((r) => ({ id: r.id, kind: "MISSION" as const, status: r.status as "APPROVED" | "REJECTED", employee: who(r.employee), date: ymdFromDayKey(r.date), endDate: r.endDate ? ymdFromDayKey(r.endDate) : null, decidedAt: r.decidedAt!.toISOString(), decidedBy: by(r.decidedById), minutes: null, days: null, notes: r.decisionNotes })),
  ];
  return items.sort((a, b) => b.decidedAt.localeCompare(a.decidedAt)).slice(0, 150);
}
