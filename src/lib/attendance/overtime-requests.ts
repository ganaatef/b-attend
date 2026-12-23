/**
 * Overtime requests on top of the existing ApprovalRequest (type OVERTIME).
 *
 * A company that requires overtime approval chooses how requests are made:
 *   OFF    – no requests; payroll pays recorded overtime as it always has.
 *   AUTO   – one request opens by itself after the accepted clock-out of a
 *            shift whose overtime (company rules) reaches the minimum.
 *   MANUAL – the employee asks for it from the same day's overtime.
 * and who decides: the employee's department manager, branch manager, or HR —
 * always within the approver's own `attendance.approve` scope. HR/owner
 * (tenant scope) can always decide, as the fallback.
 *
 * Nothing is retroactive: only shifts that end at or after
 * `overtimeRequestsFrom` (the moment requests were turned on) use requests.
 * Deciding a request never changes punches or worked hours; payroll then pays
 * approved minutes only for those shifts.
 */

import type { OvertimeApproverLevel, OvertimeRequestMode, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getPermissionAccessScopes, type PermissionAccessScopes } from "@/lib/auth/authorization";
import { ymdFromDayKey } from "@/lib/time/tenant-time";
import { notifyUsers } from "@/lib/notifications/push";

// ─── Policy ──────────────────────────────────────────────────────────────

export interface OvertimeRequestPolicy {
  mode: OvertimeRequestMode;
  level: OvertimeApproverLevel;
  /** Shifts ending at or after this instant use requests. */
  from: Date | null;
  minMinutes: number;
  /** 2 = the chosen level approves first, then HR gives the final approval. */
  steps: 1 | 2;
  /** Requests are in force: overtime on, approval required, a mode chosen, a start instant. */
  active: boolean;
}

type PolicySettings = {
  overtimeEnabled?: boolean | null;
  requireApprovalOvertime?: boolean | null;
  overtimeMinMinutes?: number | null;
  overtimeRequestMode?: OvertimeRequestMode | null;
  overtimeApproverLevel?: OvertimeApproverLevel | null;
  overtimeRequestsFrom?: Date | null;
  overtimeApprovalSteps?: number | null;
};

export function overtimeRequestPolicy(settings: PolicySettings | null | undefined): OvertimeRequestPolicy {
  const mode = settings?.overtimeRequestMode ?? "OFF";
  const from = settings?.overtimeRequestsFrom ?? null;
  const level = settings?.overtimeApproverLevel ?? "BRANCH";
  return {
    mode,
    level,
    // A second HR step only makes sense when the first one is not HR already.
    steps: settings?.overtimeApprovalSteps === 2 && level !== "HR" ? 2 : 1,
    from,
    minMinutes: Math.max(0, settings?.overtimeMinMinutes ?? 30),
    active:
      (settings?.overtimeEnabled ?? true) &&
      (settings?.requireApprovalOvertime ?? true) &&
      mode !== "OFF" &&
      from !== null,
  };
}

/**
 * Whether a shift falls under requests: requests are in force and the shift
 * ended (or, with no planned end, was clocked out) at or after the start.
 */
export function shiftUsesRequests(
  policy: OvertimeRequestPolicy,
  day: { scheduledEnd: Date | null; actualClockOut: Date | null; date: Date },
): boolean {
  if (!policy.active || !policy.from) return false;
  const end = day.scheduledEnd ?? day.actualClockOut ?? day.date;
  return end.getTime() >= policy.from.getTime();
}

/** Settings update: the start instant moves only when requests are switched on. */
export function nextRequestsFrom(params: {
  before: PolicySettings | null | undefined;
  after: { overtimeEnabled: boolean; requireApprovalOvertime: boolean; overtimeRequestMode: OvertimeRequestMode };
  now: Date;
}): Date | null {
  const wasOn = overtimeRequestPolicy(params.before).active;
  const willBeOn =
    params.after.overtimeEnabled && params.after.requireApprovalOvertime && params.after.overtimeRequestMode !== "OFF";
  if (!willBeOn) return null;
  if (wasOn && params.before?.overtimeRequestsFrom) return params.before.overtimeRequestsFrom;
  return params.now;
}

// ─── Which day gets an automatic request ───────────────────────────────────

export interface OvertimeDayFacts {
  overtimeMinutes: number;
  status: string;
  scheduleId: string | null;
  scheduledEnd: Date | null;
  actualClockOut: Date | null;
  date: Date;
  /** Any punch of the day still waiting for a location/trust review. */
  hasPunchUnderReview: boolean;
}

export type AutoRequestVerdict =
  | { create: true; minutes: number }
  | { create: false; reason: "POLICY_OFF" | "NOT_AUTO" | "BEFORE_START" | "NO_SHIFT" | "NO_CLOCK_OUT" | "BELOW_MINIMUM" | "PUNCH_UNDER_REVIEW" };

export function autoRequestVerdict(policy: OvertimeRequestPolicy, day: OvertimeDayFacts): AutoRequestVerdict {
  if (!policy.active) return { create: false, reason: "POLICY_OFF" };
  if (policy.mode !== "AUTO") return { create: false, reason: "NOT_AUTO" };
  if (!day.scheduleId) return { create: false, reason: "NO_SHIFT" };
  if (!day.actualClockOut) return { create: false, reason: "NO_CLOCK_OUT" };
  if (!shiftUsesRequests(policy, day)) return { create: false, reason: "BEFORE_START" };
  if (day.hasPunchUnderReview) return { create: false, reason: "PUNCH_UNDER_REVIEW" };
  if (day.overtimeMinutes <= 0 || day.overtimeMinutes < policy.minMinutes) return { create: false, reason: "BELOW_MINIMUM" };
  return { create: true, minutes: day.overtimeMinutes };
}

export function overtimeDedupeKey(employeeId: string, dayKey: Date) {
  return `OT:${employeeId}:${ymdFromDayKey(dayKey)}`;
}

// ─── Who may decide ──────────────────────────────────────────────────────

export function scopesAllowDecision(
  scopes: PermissionAccessScopes,
  level: OvertimeApproverLevel,
  target: { employeeId?: string; branchId: string | null; departmentId: string | null; divisionId?: string | null },
): boolean {
  if (scopes.tenant) return true;
  if (target.employeeId && scopes.superiorIds?.includes(target.employeeId)) return false;
  // The manager of the employee's directorate counts as their direct manager.
  if (level !== "HR" && target.divisionId && scopes.divisionIds?.includes(target.divisionId)) return true;
  const branch = Boolean(target.branchId && scopes.branchIds.includes(target.branchId));
  const department = Boolean(target.departmentId && scopes.departmentIds.includes(target.departmentId));
  if (level === "BRANCH" ? branch : level === "DEPARTMENT" && department) return true;
  // Managers up the reporting line, but not someone who only runs the other kind of place.
  return level !== "HR" && !branch && !department && Boolean(target.employeeId && scopes.employeeIds?.includes(target.employeeId));
}

export type OvertimeDecisionBlock = "OWN_REQUEST" | "OUT_OF_SCOPE";

/**
 * The login of an employee. Accounts are linked either way round
 * (Employee.userId or User.employeeId), so both are checked.
 */
export async function employeeLoginUserIds(companyId: string, employeeId: string, employeeUserId: string | null): Promise<string[]> {
  const linked = await db.user.findMany({ where: { companyId, employeeId }, select: { id: true } });
  const ids = new Set(linked.map((user) => user.id));
  if (employeeUserId) ids.add(employeeUserId);
  return [...ids];
}

async function employeeDivisionId(companyId: string, employeeId: string): Promise<string | null> {
  return (await db.employee.findFirst({ where: { id: employeeId, companyId }, select: { divisionId: true } }))?.divisionId ?? null;
}

export async function overtimeDecisionBlock(params: {
  companyId: string;
  actorUserId: string;
  actorRole: string;
  level: OvertimeApproverLevel;
  employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null };
  requestedById: string | null;
  requestBranchId: string | null;
}): Promise<OvertimeDecisionBlock | null> {
  if (params.requestedById === params.actorUserId) return "OWN_REQUEST";
  const own = await employeeLoginUserIds(params.companyId, params.employee.id, params.employee.userId);
  if (own.includes(params.actorUserId)) return "OWN_REQUEST";
  const scopes = await getPermissionAccessScopes({
    companyId: params.companyId,
    userId: params.actorUserId,
    legacyRole: params.actorRole,
    permission: "attendance.approve",
  });
  const target = { employeeId: params.employee.id, branchId: params.requestBranchId ?? params.employee.branchId, departmentId: params.employee.departmentId, divisionId: await employeeDivisionId(params.companyId, params.employee.id) };
  return scopesAllowDecision(scopes, params.level, target) ? null : "OUT_OF_SCOPE";
}

export type OvertimeDeciderRole =
  | { ok: true; role: "MANAGER" | "HR" }
  | { ok: false; block: OvertimeDecisionBlock | "WAITING_FOR_HR" };

/**
 * What the actor may do on this request:
 * - one step: the chosen level (or HR/owner) decides;
 * - two steps, step 1: the chosen level approves first (or rejects); HR/owner
 *   may decide directly (management override);
 * - two steps, step 2: only HR/owner gives the final decision.
 */
export async function overtimeDeciderRole(params: {
  companyId: string;
  actorUserId: string;
  actorRole: string;
  policy: Pick<OvertimeRequestPolicy, "level" | "steps">;
  step: number;
  employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null };
  requestedById: string | null;
  requestBranchId: string | null;
}): Promise<OvertimeDeciderRole> {
  if (params.requestedById === params.actorUserId) return { ok: false, block: "OWN_REQUEST" };
  const own = await employeeLoginUserIds(params.companyId, params.employee.id, params.employee.userId);
  if (own.includes(params.actorUserId)) return { ok: false, block: "OWN_REQUEST" };
  const scopes = await getPermissionAccessScopes({
    companyId: params.companyId,
    userId: params.actorUserId,
    legacyRole: params.actorRole,
    permission: "attendance.approve",
  });
  if (scopes.tenant) return { ok: true, role: "HR" };
  if (params.policy.steps === 2 && params.step >= 2) return { ok: false, block: "WAITING_FOR_HR" };
  const target = { employeeId: params.employee.id, branchId: params.requestBranchId ?? params.employee.branchId, departmentId: params.employee.departmentId, divisionId: await employeeDivisionId(params.companyId, params.employee.id) };
  return scopesAllowDecision(scopes, params.policy.level, target) ? { ok: true, role: "MANAGER" } : { ok: false, block: "OUT_OF_SCOPE" };
}

/** HR/owner users (tenant-wide approvers), never the employee: the second step. */
export async function overtimeHrUserIds(params: {
  companyId: string;
  employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null };
  exclude?: string[];
}): Promise<string[]> {
  const ids = await overtimeApproverUserIds({ companyId: params.companyId, level: "HR", employee: params.employee });
  const skip = new Set(params.exclude ?? []);
  return ids.filter((id) => !skip.has(id));
}

/**
 * Users to notify about a new request: those who can decide at the chosen
 * level; HR/owner when nobody at that level exists. Never the employee.
 */
export async function overtimeApproverUserIds(params: {
  companyId: string;
  level: OvertimeApproverLevel;
  employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null };
}): Promise<string[]> {
  const own = new Set(await employeeLoginUserIds(params.companyId, params.employee.id, params.employee.userId));
  // Directorate managers may be plain employees with no role of their own.
  const divisionManagerIds = (await db.division.findMany({ where: { companyId: params.companyId, active: true, managerUserId: { not: null } }, select: { managerUserId: true } })).flatMap((d) => d.managerUserId ?? []);
  const candidates = await db.user.findMany({
    where: {
      companyId: params.companyId,
      status: "ACTIVE",
      deletedAt: null,
      OR: [{ role: { not: "EMPLOYEE" } }, { roleAssignments: { some: { revokedAt: null, role: { code: { not: "EMPLOYEE" } } } } }, ...(divisionManagerIds.length ? [{ id: { in: divisionManagerIds } }] : [])],
    },
    select: { id: true, role: true },
    take: 2000,
  });
  const levelMatch: string[] = [];
  const tenantWide: string[] = [];
  const target = { employeeId: params.employee.id, branchId: params.employee.branchId, departmentId: params.employee.departmentId, divisionId: await employeeDivisionId(params.companyId, params.employee.id) };
  for (const user of candidates) {
    if (own.has(user.id)) continue;
    const scopes = await getPermissionAccessScopes({
      companyId: params.companyId,
      userId: user.id,
      legacyRole: user.role,
      permission: "attendance.approve",
    });
    if (scopes.tenant) {
      tenantWide.push(user.id);
      if (params.level === "HR") levelMatch.push(user.id);
    } else if (scopesAllowDecision(scopes, params.level, target)) {
      levelMatch.push(user.id);
    }
  }
  if (params.level === "HR") return levelMatch.length > 0 ? levelMatch : tenantWide;
  // The nearest manager hears about it, not everyone above them.
  const { nearestManagers } = await import("@/lib/notifications/request-events");
  const nearest = (await nearestManagers(params.companyId, params.employee.id, "attendance.approve")).filter((id) => !own.has(id) && !tenantWide.includes(id));
  const nearestAtLevel: string[] = [];
  for (const id of nearest) {
    if (levelMatch.includes(id)) { nearestAtLevel.push(id); continue; }
    const user = await db.user.findUnique({ where: { id }, select: { role: true } });
    if (user && scopesAllowDecision(await getPermissionAccessScopes({ companyId: params.companyId, userId: id, legacyRole: user.role, permission: "attendance.approve" }), params.level, target)) nearestAtLevel.push(id);
  }
  if (nearestAtLevel.length > 0) return nearestAtLevel;
  return levelMatch.length > 0 ? levelMatch : tenantWide;
}

// ─── Creating / refreshing the automatic request ───────────────────────────

type DayRow = {
  id: string;
  companyId: string;
  employeeId: string;
  branchId: string | null;
  scheduleId: string | null;
  date: Date;
  status: string;
  scheduledEnd: Date | null;
  actualClockOut: Date | null;
  overtimeMinutes: number;
};

/**
 * Called after every recalculation of an attendance day. Opens at most one
 * request per employee and day (unique dedupeKey), refreshes a still-pending
 * request when the day's figures change, and never touches a decided one.
 */
export async function syncAutoOvertimeRequest(day: DayRow, opts: { quiet?: boolean } = {}): Promise<{ created: boolean; requestId?: string; reason?: string }> {
  const settings = await db.companySettings.findUnique({
    where: { companyId: day.companyId },
    select: {
      overtimeEnabled: true,
      requireApprovalOvertime: true,
      overtimeMinMinutes: true,
      overtimeRequestMode: true,
      overtimeApproverLevel: true,
      overtimeRequestsFrom: true,
      overtimeApprovalSteps: true,
    },
  });
  const policy = overtimeRequestPolicy(settings);
  if (!policy.active || policy.mode !== "AUTO") return { created: false, reason: "NOT_AUTO" };

  const dedupeKey = overtimeDedupeKey(day.employeeId, day.date);
  const existing = await db.approvalRequest.findUnique({ where: { dedupeKey } });

  const underReview = day.scheduleId
    ? await db.punch.count({
        where: { companyId: day.companyId, employeeId: day.employeeId, scheduleId: day.scheduleId, status: "NEEDS_APPROVAL" },
      })
    : 0;
  const verdict = autoRequestVerdict(policy, {
    overtimeMinutes: day.overtimeMinutes,
    status: day.status,
    scheduleId: day.scheduleId,
    scheduledEnd: day.scheduledEnd,
    actualClockOut: day.actualClockOut,
    date: day.date,
    hasPunchUnderReview: underReview > 0,
  });

  const requestedData = (minutes: number) =>
    JSON.stringify({
      source: "AUTO",
      shiftEnd: day.scheduledEnd?.toISOString() ?? null,
      clockOut: day.actualClockOut?.toISOString() ?? null,
      proposedMinutes: minutes,
    });

  if (existing) {
    // A decided request stays as decided. A pending one follows the day.
    if (existing.status === "PENDING" && verdict.create && existing.proposedMinutes !== verdict.minutes) {
      await db.approvalRequest.update({
        where: { id: existing.id },
        data: { proposedMinutes: verdict.minutes, requestedData: requestedData(verdict.minutes) },
      });
    }
    return { created: false, requestId: existing.id, reason: "EXISTS" };
  }
  if (!verdict.create) return { created: false, reason: verdict.reason };

  let requestId: string;
  try {
    const created = await db.approvalRequest.create({
      data: {
        companyId: day.companyId,
        employeeId: day.employeeId,
        branchId: day.branchId,
        date: day.date,
        type: "OVERTIME",
        status: "PENDING",
        scheduleId: day.scheduleId,
        dedupeKey,
        proposedMinutes: verdict.minutes,
        requestedData: requestedData(verdict.minutes),
        reason: null,
        requestedById: null,
      },
    });
    requestId = created.id;
  } catch (error) {
    // Another recalculation created it first (unique dedupeKey).
    if ((error as Prisma.PrismaClientKnownRequestError)?.code === "P2002") return { created: false, reason: "EXISTS" };
    throw error;
  }

  if (!opts.quiet) await notifyApproversOfOvertime({ companyId: day.companyId, employeeId: day.employeeId, requestId, minutes: verdict.minutes, level: policy.level });
  return { created: true, requestId };
}

export async function notifyApproversOfOvertime(params: {
  companyId: string;
  employeeId: string;
  requestId: string;
  minutes: number;
  level: OvertimeApproverLevel;
}) {
  const employee = await db.employee.findFirst({
    where: { id: params.employeeId, companyId: params.companyId },
    select: { id: true, fullName: true, arabicName: true, userId: true, branchId: true, departmentId: true },
  });
  if (!employee) return;
  const recipients = await overtimeApproverUserIds({ companyId: params.companyId, level: params.level, employee });
  if (recipients.length === 0) return;
  await notifyUsers(
    recipients.map((userId) => ({
      companyId: params.companyId,
      userId,
      eventType: "OVERTIME_REQUESTED",
      title: employee.arabicName ? `${employee.arabicName} · ${employee.fullName}` : employee.fullName,
      body: JSON.stringify({ minutes: params.minutes }),
      link: `/approvals/${params.requestId}`,
    })),
  );
}

// ─── Payroll ─────────────────────────────────────────────────────────────

export type OvertimeRequestRow = { date: Date; status: string; proposedMinutes: number | null; approvedMinutes: number | null };

export interface OvertimeApprovalOutcome<T> {
  days: T[];
  /** Days under requests whose request is still pending, and their minutes. */
  pendingDays: number;
  pendingMinutes: number;
  /** Overtime minutes not paid because the request was rejected or never made. */
  unapprovedMinutes: number;
}

/**
 * Overtime minutes payroll may pay. Shifts before requests were turned on,
 * and companies without requests, keep their recorded minutes unchanged.
 * Shifts under requests keep only approved minutes (never more than recorded).
 */
export function applyOvertimeApprovals<T extends { date: Date; overtimeMinutes: number; scheduledEnd: Date | null; actualClockOut: Date | null }>(
  days: T[],
  requests: OvertimeRequestRow[],
  policy: OvertimeRequestPolicy,
): OvertimeApprovalOutcome<T> {
  if (!policy.active) return { days, pendingDays: 0, pendingMinutes: 0, unapprovedMinutes: 0 };
  const byDay = new Map<string, OvertimeRequestRow>();
  for (const request of requests) {
    const key = ymdFromDayKey(request.date);
    // Prefer a decided/pending request over a cancelled one for the same day.
    const previous = byDay.get(key);
    if (!previous || previous.status === "CANCELLED") byDay.set(key, request);
  }
  let pendingDays = 0;
  let pendingMinutes = 0;
  let unapprovedMinutes = 0;
  const out = days.map((day) => {
    if (day.overtimeMinutes <= 0 || !shiftUsesRequests(policy, day)) return day;
    const request = byDay.get(ymdFromDayKey(day.date));
    if (request?.status === "APPROVED") {
      const approved = Math.min(day.overtimeMinutes, Math.max(0, request.approvedMinutes ?? request.proposedMinutes ?? 0));
      unapprovedMinutes += day.overtimeMinutes - approved;
      return { ...day, overtimeMinutes: approved };
    }
    if (request?.status === "PENDING") {
      pendingDays++;
      pendingMinutes += request.proposedMinutes ?? day.overtimeMinutes;
    } else {
      unapprovedMinutes += day.overtimeMinutes;
    }
    return { ...day, overtimeMinutes: 0 };
  });
  return { days: out, pendingDays, pendingMinutes, unapprovedMinutes };
}
