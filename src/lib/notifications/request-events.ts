/**
 * In-app (and push) notifications around employee requests: whoever can
 * decide one hears about it, and the employee hears the decision. Failing to
 * notify never breaks the request itself.
 */
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import type { PermissionKey } from "@/lib/auth/permission-catalog";
import { employeeLoginUserIds } from "@/lib/attendance/overtime-requests";
import { scopeReaches } from "@/lib/auth/employee-directory-scope";
import { loadChart, managersAbove } from "@/lib/org/reporting";
import { notifyUsers } from "./push";

export type RequestKind = "LEAVE" | "MISSION" | "ADVANCE" | "PENALTY" | "DEVICE";

export const REQUEST_EVENTS = [
  "LEAVE_REQUESTED", "LEAVE_APPROVED", "LEAVE_REJECTED",
  "MISSION_REQUESTED", "MISSION_APPROVED", "MISSION_REJECTED",
  "ADVANCE_REQUESTED", "ADVANCE_APPROVED", "ADVANCE_REJECTED",
  "PENALTY_REQUESTED", "PENALTY_APPROVED", "PENALTY_REJECTED",
  "DEVICE_REQUESTED", "DEVICE_APPROVED", "DEVICE_REJECTED",
] as const;

const DECIDER: Record<RequestKind, PermissionKey> = {
  LEAVE: "leave.approve",
  MISSION: "attendance.approve",
  ADVANCE: "payroll.manage",
  PENALTY: "payroll.manage",
  DEVICE: "attendance.approve",
};
const LINK: Record<RequestKind, string> = { LEAVE: "/hr/leaves", MISSION: "/missions", ADVANCE: "/hr/advances", PENALTY: "/hr/penalties", DEVICE: "/approvals" };
const OWN_LINK: Record<RequestKind, string> = { LEAVE: "/requests", MISSION: "/missions", ADVANCE: "/requests", PENALTY: "/my-warnings", DEVICE: "/clock" };

/**
 * Who should hear about an employee's request: their direct manager, else that
 * manager's own manager, and so on up. Someone who cannot decide it (no login,
 * no permission) is passed over. Managers further up still see it in their list.
 */
export async function nearestManagers(companyId: string, employeeId: string, permission: PermissionKey): Promise<string[]> {
  const chart = await loadChart(companyId);
  const employee = chart.people.get(employeeId);
  if (!employee) return [];
  for (const managerId of managersAbove(chart, employeeId)) {
    // Two people can run the same branch: both are the direct manager.
    const lead = chart.leads.get(managerId);
    const same = chart.chosen.has(employeeId) || !lead ? [managerId] : [...chart.leads.values()].filter((l) => l.employeeId !== employeeId && sameScope(l, lead)).map((l) => l.employeeId);
    const users = await db.user.findMany({ where: { companyId, id: { in: same.flatMap((id) => chart.people.get(id)?.userId ?? []) }, status: "ACTIVE", deletedAt: null }, select: { id: true, role: true } });
    const able: string[] = [];
    for (const user of users) {
      const scopes = await getPermissionAccessScopes({ companyId, userId: user.id, legacyRole: user.role, permission });
      if (scopeReaches(scopes, employee)) able.push(user.id);
    }
    if (able.length > 0) return able;
  }
  return [];
}

const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
type Places = { branchIds: Set<string>; departmentIds: Set<string>; divisionIds: Set<string> };
const sameScope = (a: Places, b: Places) => sameSet(a.branchIds, b.branchIds) && sameSet(a.departmentIds, b.departmentIds) && sameSet(a.divisionIds, b.divisionIds);

/** The employee's nearest manager who holds the permission; HR/owner when there is none. */
export async function approverUserIds(companyId: string, employeeId: string, permission: PermissionKey): Promise<string[]> {
  const employee = await db.employee.findFirst({ where: { id: employeeId, companyId }, select: { userId: true, branchId: true, departmentId: true, divisionId: true } });
  if (!employee) return [];
  const own = new Set(await employeeLoginUserIds(companyId, employeeId, employee.userId));
  const nearest = (await nearestManagers(companyId, employeeId, permission)).filter((id) => !own.has(id));
  if (nearest.length > 0) return nearest;
  const divisionManagers = (await db.division.findMany({ where: { companyId, active: true, managerUserId: { not: null } }, select: { managerUserId: true } })).flatMap((d) => d.managerUserId ?? []);
  const users = await db.user.findMany({
    where: { companyId, status: "ACTIVE", deletedAt: null, OR: [{ role: { not: "EMPLOYEE" } }, { roleAssignments: { some: { revokedAt: null, role: { code: { not: "EMPLOYEE" } } } } }, { id: { in: divisionManagers } }] },
    select: { id: true, role: true },
    take: 2000,
  });
  const direct: string[] = [];
  const companyWide: string[] = [];
  for (const user of users) {
    if (own.has(user.id)) continue;
    const scopes = await getPermissionAccessScopes({ companyId, userId: user.id, legacyRole: user.role, permission });
    if (scopes.tenant) companyWide.push(user.id);
    else if (scopeReaches(scopes, { ...employee, id: employeeId })) direct.push(user.id);
  }
  return direct.length > 0 ? direct : companyWide;
}

export type RequestFacts = { date?: string | null; endDate?: string | null; days?: number | null; amount?: number | null; notes?: string | null; title?: string | null };

export async function notifyRequestCreated(input: { companyId: string; employeeId: string; kind: RequestKind; facts: RequestFacts; exclude?: string | null }) {
  try {
    const [employee, users] = await Promise.all([
      db.employee.findFirst({ where: { id: input.employeeId, companyId: input.companyId }, select: { fullName: true, arabicName: true } }),
      approverUserIds(input.companyId, input.employeeId, DECIDER[input.kind]),
    ]);
    await notifyUsers(users.filter((id) => id !== input.exclude).map((userId) => ({
      companyId: input.companyId, userId, eventType: `${input.kind}_REQUESTED`,
      title: employee?.arabicName || employee?.fullName || "", body: JSON.stringify(input.facts), link: LINK[input.kind],
    })));
  } catch (error) {
    console.error("[notify] request created:", (error as Error).message);
  }
}

export async function notifyRequestDecided(input: { companyId: string; employeeId: string; kind: RequestKind; approved: boolean; facts: RequestFacts }) {
  try {
    const employee = await db.employee.findFirst({ where: { id: input.employeeId, companyId: input.companyId }, select: { userId: true } });
    const users = await employeeLoginUserIds(input.companyId, input.employeeId, employee?.userId ?? null);
    const eventType = `${input.kind}_${input.approved ? "APPROVED" : "REJECTED"}`;
    await notifyUsers(users.map((userId) => ({ companyId: input.companyId, userId, eventType, title: eventType, body: JSON.stringify(input.facts), link: OWN_LINK[input.kind] })));
  } catch (error) {
    console.error("[notify] request decided:", (error as Error).message);
  }
}
