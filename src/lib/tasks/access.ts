/**
 * Who may see and manage which tasks. Reuses the IAM scopes: a task belongs to
 * the branch and department its assignee had when it was given.
 *  - The assignee always sees their own task and moves it forward.
 *  - tasks.view / tasks.manage in TENANT, BRANCH or DEPARTMENT scope cover the
 *    tasks of that scope (legacy branch managers: the branches they manage;
 *    HR admins: the company; owners: everything).
 *  - A directorate (Division) manager views and manages every task of their
 *    directorate, whatever the branch or department.
 *  - Only tasks.manage may assign, review or cancel, and never on a task
 *    assigned to oneself.
 */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { getPermissionAccessScopes, type PermissionAccessScopes } from "@/lib/auth/authorization";

/** IAM scopes plus the directorates the person manages. */
export type TaskScope = PermissionAccessScopes & { divisionIds: string[] };

export interface TaskActor {
  companyId: string;
  userId: string;
  /** Legacy role on the session (COMPANY_OWNER, HR_ADMIN, BRANCH_MANAGER, EMPLOYEE). */
  role: string;
  email: string;
}

export interface TaskScopes {
  view: TaskScope;
  manage: TaskScope;
}

/** Active directorates this user manages. */
export async function managedDivisionIds(companyId: string, userId: string) {
  const rows = await db.division.findMany({ where: { companyId, managerUserId: userId, active: true }, select: { id: true } });
  return rows.map((row) => row.id);
}

export async function loadTaskScopes(actor: TaskActor): Promise<TaskScopes> {
  const [view, manage, divisionIds] = await Promise.all([
    getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "tasks.view" }),
    getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "tasks.manage" }),
    managedDivisionIds(actor.companyId, actor.userId),
  ]);
  return { view: { ...view, divisionIds }, manage: { ...manage, divisionIds } };
}

/** Team scope only: the SELF scope never covers other people's tasks. */
export function scopeCovers(scope: TaskScope, target: { /** The person, or the assignee of a task. */ id?: string; assigneeEmployeeId?: string; divisionId?: string | null; branchId: string | null; departmentId: string | null }): boolean {
  if (scope.tenant) return true;
  const personId = target.assigneeEmployeeId ?? target.id;
  if (personId && scope.superiorIds?.includes(personId)) return false;
  if (personId && scope.employeeIds?.includes(personId)) return true;
  if (target.divisionId && scope.divisionIds.includes(target.divisionId)) return true;
  if (target.branchId && scope.branchIds.includes(target.branchId)) return true;
  if (target.departmentId && scope.departmentIds.includes(target.departmentId)) return true;
  return false;
}

export function hasTeamScope(scope: TaskScope) {
  return scope.tenant || scope.branchIds.length > 0 || scope.departmentIds.length > 0 || scope.divisionIds.length > 0 || (scope.employeeIds?.length ?? 0) > 0;
}

/** Prisma filter for the team tasks a scope covers (null: none). */
export function teamTaskWhere(scope: TaskScope): Prisma.TaskWhereInput | null {
  if (scope.tenant) return {};
  const or: Prisma.TaskWhereInput[] = [];
  if (scope.divisionIds.length) or.push({ divisionId: { in: scope.divisionIds } });
  if (scope.branchIds.length) or.push({ branchId: { in: scope.branchIds } });
  if (scope.departmentIds.length) or.push({ departmentId: { in: scope.departmentIds } });
  if (scope.employeeIds?.length) or.push({ assigneeEmployeeId: { in: scope.employeeIds } });
  return or.length ? { OR: or, ...(scope.superiorIds?.length ? { NOT: { assigneeEmployeeId: { in: scope.superiorIds } } } : {}) } : null;
}

/** Employees a scope covers (for pickers and filters). */
export function teamEmployeeWhere(scope: TaskScope): Prisma.EmployeeWhereInput | null {
  return hasTeamScope(scope) ? teamEmployeeScopeWhere(scope) : null;
}

export function mergeScopes(a: TaskScope, b: TaskScope): TaskScope {
  return {
    tenant: a.tenant || b.tenant,
    divisionIds: [...new Set([...a.divisionIds, ...b.divisionIds])],
    branchIds: [...new Set([...a.branchIds, ...b.branchIds])],
    departmentIds: [...new Set([...a.departmentIds, ...b.departmentIds])],
    employeeIds: [...new Set([...(a.employeeIds ?? []), ...(b.employeeIds ?? [])])],
    superiorIds: [...new Set([...(a.superiorIds ?? []), ...(b.superiorIds ?? [])])],
    self: a.self || b.self,
  };
}

export type TaskRelation = { assignee: boolean; viewer: boolean; reviewer: boolean };

export function relationTo(
  scopes: TaskScopes,
  actor: TaskActor,
  task: { assigneeEmployeeId: string; assigneeUserId: string | null; divisionId?: string | null; branchId: string | null; departmentId: string | null },
): TaskRelation {
  const assignee = Boolean(task.assigneeUserId && task.assigneeUserId === actor.userId);
  const manages = scopeCovers(scopes.manage, task);
  return {
    assignee,
    reviewer: manages && !assignee,
    viewer: assignee || manages || scopeCovers(scopes.view, task),
  };
}
