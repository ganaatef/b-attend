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
import { decideShiftSwap } from "@/lib/schedules/shift-swaps";
import { approveLeaveRequest, rejectLeaveRequest } from "@/lib/hr/leave-decisions";
import { leaveTypeArabicName } from "@/lib/hr/leave-rules";
import { decideSalaryAdvance } from "@/lib/hr/salary-advances";
import { defaultDeductMonth } from "@/lib/hr/salary-advance-rules";
import { tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import type { MobileEmployeeContext } from "@/lib/auth/mobile";

export type ManagerActor = { companyId: string; userId: string; role: string; email: string; employeeId: string };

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
  kind: "OVERTIME" | "LEAVE" | "ADVANCE" | "SWAP" | "CLOCK_FIX";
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
};

export async function managerInbox(actor: ManagerActor, scopes: ManagerScopes): Promise<InboxItem[]> {
  const companyId = actor.companyId;
  const people = new Map<string, { id: string; fullName: string; arabicName: string | null; jobTitle: string | null; branchId: string | null; departmentId: string | null }>();
  const loadPeople = async (ids: string[]) => {
    const missing = ids.filter((id) => !people.has(id));
    if (missing.length === 0) return;
    const rows = await db.employee.findMany({
      where: { companyId, id: { in: missing } },
      select: { id: true, fullName: true, arabicName: true, jobTitle: true, branchId: true, departmentId: true },
    });
    for (const row of rows) people.set(row.id, row);
  };
  const person = (id: string) => {
    const p = people.get(id);
    return { id, name: p?.fullName ?? "", arabicName: p?.arabicName ?? null, jobTitle: p?.jobTitle ?? null };
  };
  const notMine = (id: string) => id !== actor.employeeId;
  const items: InboxItem[] = [];

  if (hasTeam(scopes.overtime)) {
    const rows = await db.approvalRequest.findMany({ where: { companyId, type: "OVERTIME", status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 100 });
    await loadPeople(rows.map((r) => r.employeeId));
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.overtime, { branchId: r.branchId ?? p.branchId, departmentId: p.departmentId })) continue;
      // Step 2 waits for HR (tenant scope) only.
      if (r.approvalStep >= 2 && !scopes.overtime.tenant) continue;
      items.push({ kind: "OVERTIME", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: r.date ? ymdFromDayKey(r.date) : null, minutes: r.proposedMinutes, step: r.approvalStep, reason: r.reason });
    }
  }
  if (hasTeam(scopes.overtime)) {
    const rows = await db.approvalRequest.findMany({ where: { companyId, type: { in: [...CLOCK_FIX_TYPES] }, status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 100 });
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

  if (hasTeam(scopes.leave)) {
    const rows = await db.leaveRequest.findMany({ where: { companyId, status: "PENDING" }, include: { leaveType: { select: { name: true, code: true } }, attachment: { select: { id: true, mimeType: true } } }, orderBy: { createdAt: "asc" }, take: 100 });
    await loadPeople(rows.map((r) => r.employeeId));
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.leave, p)) continue;
      items.push({ kind: "LEAVE", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: ymdFromDayKey(r.startDate), endDate: ymdFromDayKey(r.endDate), days: r.daysCount, leaveType: r.leaveType.name, leaveTypeAr: leaveTypeArabicName(r.leaveType), document: r.attachment, reason: r.reason });
    }
  }
  if (hasTeam(scopes.advances) && (await canUseHrFeature(companyId, "hr_advances")).allowed) {
    const rows = await db.salaryAdvance.findMany({ where: { companyId, status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 100 });
    await loadPeople(rows.map((r) => r.employeeId));
    for (const r of rows) {
      const p = people.get(r.employeeId);
      if (!p || !notMine(r.employeeId) || !inScope(scopes.advances, p)) continue;
      items.push({ kind: "ADVANCE", id: r.id, employee: person(r.employeeId), createdAt: r.createdAt.toISOString(), date: null, amount: r.amount, currency: r.currency, reason: r.reason });
    }
  }
  if (hasTeam(scopes.swaps)) {
    const rows = await db.shiftSwapRequest.findMany({ where: { companyId, status: "PENDING_MANAGER" }, orderBy: { createdAt: "asc" }, take: 100 });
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
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export type DecideInput = { kind: InboxItem["kind"]; id: string; approve: boolean; notes?: string | null; minutes?: number | null };

export async function managerDecide(actor: ManagerActor, input: DecideInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const notes = input.notes?.trim() || null;
  if (!input.approve && (!notes || notes.length < 3)) return { ok: false, error: "REASON_REQUIRED" };
  const legacy = { tenantId: actor.companyId, userId: actor.userId, role: actor.role, email: actor.email };
  switch (input.kind) {
    case "CLOCK_FIX": {
      const result = await decideClockFixRequest({ companyId: actor.companyId, actor: { userId: actor.userId, role: actor.role, email: actor.email }, requestId: input.id, approve: input.approve, notes });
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
      const result = input.approve ? await approveLeaveRequest(legacy, input.id) : await rejectLeaveRequest(legacy, input.id, notes ?? undefined);
      if (result.ok) return { ok: true };
      const map: Record<string, string> = { "Permission denied": "OUT_OF_SCOPE", "Request is not pending": "NOT_PENDING" };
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
