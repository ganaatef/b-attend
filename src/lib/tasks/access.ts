/**
 * Who may see and manage which tasks. Reuses the IAM scopes: a task belongs to
 * the branch and department its assignee had when it was given.
 *  - The assignee always sees their own task and moves it forward.
 *  - tasks.view / tasks.manage in TENANT, BRANCH or DEPARTMENT scope cover the
 *    tasks of that scope (legacy branch managers: the branches they manage;
 *    HR admins: the company; owners: everything).
 *  - Only tasks.manage may assign, review or cancel, and never on a task
 *    assigned to oneself.
 */
import type { Prisma } from "@prisma/client";
import { getPermissionAccessScopes, type PermissionAccessScopes } from "@/lib/auth/authorization";

export interface TaskActor {
  companyId: string;
  userId: string;
  /** Legacy role on the session (COMPANY_OWNER, HR_ADMIN, BRANCH_MANAGER, EMPLOYEE). */
  role: string;
  email: string;
}

export interface TaskScopes {
  view: PermissionAccessScopes;
  manage: PermissionAccessScopes;
}

export async function loadTaskScopes(actor: TaskActor): Promise<TaskScopes> {
  const [view, manage] = await Promise.all([
    getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "tasks.view" }),
    getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "tasks.manage" }),
  ]);
  return { view, manage };
}

/** Team scope only: the SELF scope never covers other people's tasks. */
export function scopeCovers(scope: PermissionAccessScopes, target: { branchId: string | null; departmentId: string | null }): boolean {
  if (scope.tenant) return true;
  if (target.branchId && scope.branchIds.includes(target.branchId)) return true;
  if (target.departmentId && scope.departmentIds.includes(target.departmentId)) return true;
  return false;
}

export function hasTeamScope(scope: PermissionAccessScopes) {
  return scope.tenant || scope.branchIds.length > 0 || scope.departmentIds.length > 0;
}

/** Prisma filter for the team tasks a scope covers (null: none). */
export function teamTaskWhere(scope: PermissionAccessScopes): Prisma.TaskWhereInput | null {
  if (scope.tenant) return {};
  const or: Prisma.TaskWhereInput[] = [];
  if (scope.branchIds.length) or.push({ branchId: { in: scope.branchIds } });
  if (scope.departmentIds.length) or.push({ departmentId: { in: scope.departmentIds } });
  return or.length ? { OR: or } : null;
}

export function mergeScopes(a: PermissionAccessScopes, b: PermissionAccessScopes): PermissionAccessScopes {
  return {
    tenant: a.tenant || b.tenant,
    branchIds: [...new Set([...a.branchIds, ...b.branchIds])],
    departmentIds: [...new Set([...a.departmentIds, ...b.departmentIds])],
    self: a.self || b.self,
  };
}

export type TaskRelation = { assignee: boolean; viewer: boolean; reviewer: boolean };

export function relationTo(
  scopes: TaskScopes,
  actor: TaskActor,
  task: { assigneeUserId: string | null; branchId: string | null; departmentId: string | null },
): TaskRelation {
  const assignee = Boolean(task.assigneeUserId && task.assigneeUserId === actor.userId);
  const manages = scopeCovers(scopes.manage, task);
  return {
    assignee,
    reviewer: manages && !assignee,
    viewer: assignee || manages || scopeCovers(scopes.view, task),
  };
}
