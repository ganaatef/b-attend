/**
 * Manager screens of the staff app: what the signed-in employee may manage
 * (from their roles and scopes, exactly as on the website), the requests
 * waiting for them, deciding them, and the employee file.
 *
 * Every decision goes through the same library function the website uses,
 * so scope, self-approval and double-decision rules stay identical.
 */
import { db } from "@/lib/db";
import { getPermissionAccessScopes, evaluatePermission, type PermissionAccessScopes } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { decideOvertimeRequest } from "@/lib/attendance/overtime-decisions";
import { CLOCK_FIX_TYPES, decideClockFixRequest, resolveClockFix } from "@/lib/attendance/clock-fix-decisions";
import { decideDevice } from "@/lib/attendance/device-lock";
import { decideMission } from "@/lib/attendance/missions";
import { overtimeRequestPolicy } from "@/lib/attendance/overtime-requests";
import { decideShiftSwap } from "@/lib/schedules/shift-swaps";
import { WORKED_DURING_LEAVE, workedLeaveDays } from "@/lib/hr/worked-leave-days";
import { approveLeaveRequest, rejectLeaveRequest } from "@/lib/hr/leave-decisions";
import { leaveTypeArabicName } from "@/lib/hr/leave-rules";
import { decideSalaryAdvance } from "@/lib/hr/salary-advances";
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
  return scope.tenant || scope.branchIds.length > 0 || scope.departmentIds.length > 0 || (scope.divisionIds?.length ?? 0) > 0;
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

export function inScope(scope: PermissionAccessScopes, employee: { branchId: string | null; departmentId: string | null; divisionId?: string | null }) {
  if (scope.tenant) return true;
  return Boolean(
    (employee.branchId && scope.branchIds.includes(employee.branchId)) ||
    (employee.departmentId && scope.departmentIds.includes(employee.departmentId)) ||
    (employee.divisionId && scope.divisionIds?.includes(employee.divisionId)),
  );
}

/** Prisma filter for employees in a scope. */
export function scopeWhere(scope: PermissionAccessScopes) {
  if (scope.tenant) return {};
  return { OR: [{ branchId: { in: scope.branchIds } }, { departmentId: { in: scope.departmentIds } }, { divisionId: { in: scope.divisionIds ?? [] } }] };
}

export type InboxItem = {
  kind: "OVERTIME" | "LEAVE" | "ADVANCE" | "SWAP" | "CLOCK_FIX" | "MISSION" | "DEVICE";
  /** DEVICE: the new phone, and the one it would replace. */
  device?: { label: string | null; current: string | null };
  /** CLOCK_FIX: which punch and the time the employee asks for (HH:mm). */
  fix?: { type: string; time: string | null; at?: string | null; clockIn: string | null };
  id: string;
  employee: { id: string; name: string; arabicName: string | null; jobTitle: string | null };
  createdAt: string;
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

/** The oldest requests of each kind; `more` when some newer ones wait behind them. */
export async function managerInboxPage(actor: ManagerActor, scopes: ManagerScopes): Promise<{ items: InboxItem[]; more: boolean }> {
  let more = false;
  const oldest = <T>(rows: T[], limit: number): T[] => { if (rows.length >= limit) more = true; return rows; };
  const companyId = actor.companyId;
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
  const mine = (scope: PermissionAccessScopes) => (scope.tenant ? {} : { employee: scopeWhere(scope) });
  const notMine = (id: string) => id !== actor.employeeId;
  const items: InboxItem[] = [];

  if (hasTeam(scopes.overtime)) {
    const rows = oldest(await db.approvalRequest.findMany({ where: { companyId, type: "OVERTIME", status: "PENDING", ...(scopes.overtime.tenant ? {} : { OR: [mine(scopes.overtime), { branchId: { in: scopes.overtime.branchIds } }] }) }, orderBy: { createdAt: "asc" }, take: 300 }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    const [settings, otDays, approvers] = await Promise.all([
      db.companySettings.findUnique({ where: { companyId }, select: { overtimeApprovalSteps: true, overtimeApproverLevel: true } }),
      rows.length ? db.attendanceDay.findMany({ where: { companyId, OR: rows.filter((r) => r.date).map((r) => ({ employeeId: r.employeeId, date: r.date! })) }, select: { employeeId: true, date: true, actualClockIn: true, actualClockOut: true, scheduledStart: true, scheduledEnd: true } }) : [],
      db.user.findMany({ where: { companyId, id: { in: rows.flatMap((r) => r.firstApprovedById ?? []) } }, select: { id: true, name: true } }),
    ]);
    const steps = overtimeRequestPolicy(settings).steps;
    for (const r of rows) {
      const p = people.get(r.employeeId);
      const d = otDays.find((x) => x.employeeId === r.employeeId && r.date && x.date.getTime() === r.date.getTime());
      if (!p || !notMine(r.employeeId) || !inScope(scopes.overtime, { branchId: r.branchId ?? p.branchId, departmentId: p.departmentId, divisionId: p.divisionId })) continue;
      // Step 2 waits for HR (tenant scope) only.
      if (r.approvalStep >= 2 && !scopes.overtime.tenant) continue;
      items.push({ kind: "OVERTIME", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: r.date ? ymdFromDayKey(r.date) : null, minutes: r.firstApprovedMinutes ?? r.proposedMinutes, step: r.approvalStep, steps, reason: r.reason,
        firstApprover: approvers.find((u) => u.id === r.firstApprovedById)?.name ?? null,
        day: { clockIn: d?.actualClockIn?.toISOString() ?? null, clockOut: d?.actualClockOut?.toISOString() ?? null, shiftStart: d?.scheduledStart?.toISOString() ?? null, shiftEnd: d?.scheduledEnd?.toISOString() ?? null },
      });
    }
  }
  if (hasTeam(scopes.overtime)) {
    const rows = oldest(await db.approvalRequest.findMany({ where: { companyId, type: { in: [...CLOCK_FIX_TYPES] }, status: "PENDING", ...mine(scopes.overtime) }, orderBy: { createdAt: "asc" }, take: 100 }), 100);
    await loadPeople(rows.map((r) => r.employeeId));
    const fixTimeZone = await getCompanyTimeZone(companyId);
    const days = rows.length
      ? await db.attendanceDay.findMany({ where: { companyId, OR: rows.filter((r) => r.date).map((r) => ({ employeeId: r.employeeId, date: r.date! })) }, select: { employeeId: true, date: true, actualClockIn: true } })
      : [];
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || r.requestedById === actor.userId || !inScope(scopes.overtime, p)) continue;
      const data = r.requestedData ? JSON.parse(r.requestedData) : {};
      const resolved = await resolveClockFix({ companyId, request: r, timeZone: fixTimeZone });
      const day = days.find((d) => d.employeeId === r.employeeId && r.date && d.date.getTime() === r.date.getTime());
      items.push({
        kind: "CLOCK_FIX", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: r.date ? ymdFromDayKey(r.date) : null, reason: r.reason,
        fix: { type: r.type, time: (r.type === "MANUAL_CLOCK_IN" ? data.clockIn : data.clockOut) ?? null, at: resolved.at?.toISOString() ?? null, clockIn: day?.actualClockIn?.toISOString() ?? null },
      });
    }
  }

  if (hasTeam(scopes.overtime)) {
    const rows = oldest(await db.employeeDevice.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.overtime) }, orderBy: { createdAt: "asc" }, take: 300 }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    const current = rows.length ? await db.employeeDevice.findMany({ where: { companyId, activeEmployee: { in: rows.map((r) => r.employeeId) } }, select: { employeeId: true, label: true } }) : [];
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.overtime, p)) continue;
      items.push({ kind: "DEVICE", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: null, reason: null, device: { label: r.label, current: current.find((c) => c.employeeId === r.employeeId)?.label ?? null } });
    }
  }

  if (hasTeam(scopes.overtime)) {
    const rows = oldest(await db.missionRequest.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.overtime) }, orderBy: { createdAt: "asc" }, take: 300 }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || r.requestedById === actor.userId || !inScope(scopes.overtime, p)) continue;
      items.push({ kind: "MISSION", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: ymdFromDayKey(r.date), endDate: r.endDate ? ymdFromDayKey(r.endDate) : null, location: r.location, reason: r.reason });
    }
  }

  if (hasTeam(scopes.leave)) {
    const rows = oldest(await db.leaveRequest.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.leave) }, include: { leaveType: { select: { name: true, code: true } }, attachment: { select: { id: true, mimeType: true } } }, orderBy: { createdAt: "asc" }, take: 300 }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    const worked = await workedLeaveDays(companyId, rows);
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.leave, p)) continue;
      items.push({ kind: "LEAVE", id: r.id, workedDays: worked.get(r.id), employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: ymdFromDayKey(r.startDate), endDate: ymdFromDayKey(r.endDate), days: r.daysCount, leaveType: r.leaveType.name, leaveTypeAr: leaveTypeArabicName(r.leaveType), document: r.attachment, reason: r.reason });
    }
  }
  if (hasTeam(scopes.advances) && (await canUseHrFeature(companyId, "hr_advances")).allowed) {
    const rows = oldest(await db.salaryAdvance.findMany({ where: { companyId, status: "PENDING", ...mine(scopes.advances) }, orderBy: { createdAt: "asc" }, take: 300 }), 300);
    await loadPeople(rows.map((r) => r.employeeId));
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.advances, p)) continue;
      items.push({ kind: "ADVANCE", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: null, amount: r.amount, currency: r.currency, reason: r.reason });
    }
  }
  if (hasTeam(scopes.swaps)) {
    const rows = oldest(await db.shiftSwapRequest.findMany({ where: { companyId, status: "PENDING_MANAGER" }, orderBy: { createdAt: "asc" }, take: 1000 }), 1000);
    const schedules = await db.schedule.findMany({ where: { companyId, id: { in: rows.map((r) => r.requesterScheduleId) } }, select: { id: true, branchId: true, date: true } });
    await loadPeople(rows.flatMap((r) => [r.requesterEmployeeId, r.targetEmployeeId]));
    for (const r of rows) {
      const shift = schedules.find((s) => s.id === r.requesterScheduleId);
      if (!shift || r.requesterEmployeeId === actor.employeeId || r.targetEmployeeId === actor.employeeId) continue;
      if (!scopes.swaps.tenant && !(shift.branchId && scopes.swaps.branchIds.includes(shift.branchId))) continue;
      items.push({
        kind: "SWAP", id: r.id, employee: person(r.requesterEmployeeId), createdAt: r.createdAt.toISOString(), date: ymdFromDayKey(shift.date), reason: r.reason,
        swap: { colleague: people.get(r.targetEmployeeId)?.fullName ?? null, exchange: Boolean(r.targetScheduleId) },
      });
    }
  }
  return { items: items.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), more };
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
      const map: Record<string, string> = { "Permission denied": "OUT_OF_SCOPE", "Request is not pending": "NOT_PENDING", [WORKED_DURING_LEAVE]: "WORKED_DURING_LEAVE" };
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
      const decided = await decideSalaryAdvance({ companyId: actor.companyId, advanceId: advance.id, decision: input.approve ? "APPROVED" : "REJECTED", decidedById: actor.userId, decisionNote: notes, deductMonth });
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
