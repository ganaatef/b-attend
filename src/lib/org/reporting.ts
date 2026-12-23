/** Loads the reporting chart (see reporting-chart.ts) of a company. */
import { db } from "@/lib/db";
import { buildChart, managersAbove, peopleUnder, type Chart, type ChartPerson, type Lead } from "./reporting-chart";

export { managersAbove, peopleUnder };

/** Holding one of these over a branch or department makes someone its manager. */
const LEAD_PERMISSIONS = ["attendance.approve", "leave.approve"];

export type CompanyChart = Chart & {
  people: Map<string, ChartPerson & { userId: string | null }>;
  /** Sign-in of an employee, whichever side the link was made on. */
  employeeOfUser: Map<string, string>;
};

/** Requests that ask for the same company at the same moment share one load. */
const loading = new Map<string, Promise<CompanyChart>>();

export function loadChart(companyId: string): Promise<CompanyChart> {
  const running = loading.get(companyId);
  if (running) return running;
  const next = readChart(companyId).finally(() => loading.delete(companyId));
  loading.set(companyId, next);
  return next;
}

async function readChart(companyId: string): Promise<CompanyChart> {
  const now = new Date();
  const [employees, linked, assignments, legacy, divisions, departments] = await Promise.all([
    db.employee.findMany({ where: { companyId, deletedAt: null, status: { not: "LEFT" } }, select: { id: true, userId: true, managerId: true, branchId: true, departmentId: true, divisionId: true }, orderBy: { id: "asc" } }),
    db.user.findMany({ where: { companyId, employeeId: { not: null } }, select: { id: true, employeeId: true } }),
    db.userRoleAssignment.findMany({
      where: {
        companyId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], scopeType: { in: ["BRANCH", "DEPARTMENT"] }, scopeId: { not: null },
        user: { status: "ACTIVE", deletedAt: null }, role: { deletedAt: null, permissions: { some: { permissionKey: { in: LEAD_PERMISSIONS } } } },
      },
      select: { userId: true, scopeType: true, scopeId: true },
    }),
    // Branch managers from before role assignments: the branches that name them.
    db.user.findMany({ where: { companyId, role: "BRANCH_MANAGER", status: "ACTIVE", deletedAt: null, roleAssignments: { none: {} } }, select: { id: true } }),
    db.division.findMany({ where: { companyId, active: true, managerUserId: { not: null } }, select: { id: true, managerUserId: true } }),
    db.department.findMany({ where: { companyId }, select: { id: true, divisionId: true } }),
  ]);
  const legacyBranches = legacy.length ? await db.branch.findMany({ where: { companyId, deletedAt: null, managerId: { in: legacy.map((u) => u.id) } }, select: { id: true, managerId: true } }) : [];

  const employeeOfUser = new Map(linked.map((u) => [u.id, u.employeeId!]));
  for (const e of employees) if (e.userId) employeeOfUser.set(e.userId, e.id);
  const userOf = new Map([...employeeOfUser].map(([user, employee]) => [employee, user]));

  const leads = new Map<string, Lead>();
  const lead = (userId: string) => {
    const employeeId = employeeOfUser.get(userId);
    if (!employeeId) return null;
    const known = leads.get(employeeId) ?? { employeeId, branchIds: new Set<string>(), departmentIds: new Set<string>(), divisionIds: new Set<string>() };
    leads.set(employeeId, known);
    return known;
  };
  for (const a of assignments) (a.scopeType === "BRANCH" ? lead(a.userId)?.branchIds : lead(a.userId)?.departmentIds)?.add(a.scopeId!);
  for (const b of legacyBranches) lead(b.managerId!)?.branchIds.add(b.id);
  for (const d of divisions) lead(d.managerUserId!)?.divisionIds.add(d.id);

  const chart = buildChart(employees, [...leads.values()], new Map(departments.map((d) => [d.id, d.divisionId])));
  return { ...chart, employeeOfUser, people: new Map(employees.map((e) => [e.id, { ...e, userId: e.userId ?? userOf.get(e.id) ?? null }])) };
}

/**
 * The people a login manages through the chart, and the managers above it.
 * chosenIds: only the teams of people whose file names this login as manager.
 */
export async function reportingReach(companyId: string, userId: string): Promise<{ employeeIds: string[]; chosenIds: string[]; superiorIds: string[] }> {
  const none = { employeeIds: [], chosenIds: [], superiorIds: [] };
  const me = await db.employee.findFirst({ where: { companyId, deletedAt: null, OR: [{ userId }, { user: { id: userId } }] }, select: { id: true } });
  if (!me) return none;
  // Most people manage nobody: don't read the whole chart for them.
  const [reports, leads, divisions, branches] = await Promise.all([
    db.employee.findFirst({ where: { companyId, managerId: me.id, deletedAt: null }, select: { id: true } }),
    db.userRoleAssignment.findFirst({ where: { companyId, userId, revokedAt: null, scopeType: { in: ["BRANCH", "DEPARTMENT"] } }, select: { id: true } }),
    db.division.findFirst({ where: { companyId, managerUserId: userId, active: true }, select: { id: true } }),
    db.branch.findFirst({ where: { companyId, managerId: userId, deletedAt: null }, select: { id: true } }),
  ]);
  if (!reports && !leads && !divisions && !branches) return none;
  const chart = await loadChart(companyId);
  const chosen = (chart.reportsOf.get(me.id) ?? []).filter((id) => chart.chosen.has(id));
  return {
    employeeIds: peopleUnder(chart, me.id),
    chosenIds: [...new Set(chosen.flatMap((id) => [id, ...peopleUnder(chart, id)]))],
    superiorIds: managersAbove(chart, me.id),
  };
}

export type SetManagerError = "NOT_FOUND" | "MANAGER_NOT_FOUND" | "LOOP";

/** Chooses (or with null clears) the direct manager of several people at once. */
export async function setDirectManager(companyId: string, employeeIds: string[], managerId: string | null): Promise<{ ok: true; before: Record<string, string | null> } | { ok: false; error: SetManagerError }> {
  const ids = [...new Set(employeeIds)];
  if (ids.length === 0) return { ok: false, error: "NOT_FOUND" };
  return db.$transaction(async (tx) => {
    // One change of the chart at a time, so two changes cannot close a loop.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`org:${companyId}`}))`;
    const people = await tx.employee.findMany({ where: { companyId, id: { in: ids }, deletedAt: null }, select: { id: true, managerId: true } });
    if (people.length !== ids.length) return { ok: false, error: "NOT_FOUND" } as const;
    if (managerId) {
      const all = new Map((await tx.employee.findMany({ where: { companyId, deletedAt: null }, select: { id: true, managerId: true, status: true } })).map((e) => [e.id, e]));
      if (!all.has(managerId) || all.get(managerId)!.status === "LEFT") return { ok: false, error: "MANAGER_NOT_FOUND" } as const;
      const seen = new Set<string>();
      for (let at: string | null = managerId; at && !seen.has(at); at = all.get(at)?.managerId ?? null) {
        if (ids.includes(at)) return { ok: false, error: "LOOP" } as const;
        seen.add(at);
      }
    }
    await tx.employee.updateMany({ where: { companyId, id: { in: ids } }, data: { managerId } });
    return { ok: true, before: Object.fromEntries(people.map((p) => [p.id, p.managerId])) } as const;
  });
}
