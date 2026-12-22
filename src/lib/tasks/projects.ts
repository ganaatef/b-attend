/** Projects: tasks grouped around one piece of work, with their progress. */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { dayKeyFromYmd, isYmd } from "@/lib/time/tenant-time";
import { hasTeamScope, loadTaskScopes, mergeScopes, teamTaskWhere, type TaskActor } from "./access";
import { WORKING_TASK_STATUSES } from "./workflow";

export type ProjectError = "FORBIDDEN" | "NAME_REQUIRED" | "INVALID_DUE" | "NOT_FOUND";

/** Projects the manager may see: all for company-wide scope, else their own and those holding tasks in their scope. */
async function visible(actor: TaskActor) {
  const scopes = await loadTaskScopes(actor);
  const scope = mergeScopes(scopes.view, scopes.manage);
  const team = teamTaskWhere(scope);
  if (!team) return null;
  const where: Prisma.TaskProjectWhereInput = { companyId: actor.companyId, ...(scope.tenant ? {} : { OR: [{ createdByUserId: actor.userId }, { tasks: { some: team } }] }) };
  return { where, team, canManage: hasTeamScope(scopes.manage), tenant: scope.tenant };
}

export async function listProjects(actor: TaskActor, options: { open?: boolean } = {}, now: Date = new Date()) {
  const access = await visible(actor);
  if (!access) return null;
  const projects = await db.taskProject.findMany({ where: { AND: [access.where, options.open ? { closedAt: null } : {}] }, orderBy: [{ closedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }], take: 200 });
  // Counts cover only the tasks this manager may see.
  const mine: Prisma.TaskWhereInput = { AND: [{ companyId: actor.companyId, projectId: { in: projects.map((p) => p.id) } }, access.team] };
  const [counts, late] = await Promise.all([
    db.task.groupBy({ by: ["projectId", "status"], where: mine, _count: { _all: true } }),
    db.task.groupBy({ by: ["projectId"], where: { AND: [mine, { dueAt: { lt: now }, status: { in: [...WORKING_TASK_STATUSES] } }] }, _count: { _all: true } }),
  ]);
  return {
    canManage: access.canManage,
    projects: projects.map((p) => {
      const rows = counts.filter((c) => c.projectId === p.id && c.status !== "CANCELLED");
      const total = rows.reduce((sum, r) => sum + r._count._all, 0);
      const done = rows.filter((r) => r.status === "COMPLETED" || r.status === "NOT_COMPLETED").reduce((sum, r) => sum + r._count._all, 0);
      return { id: p.id, name: p.name, description: p.description, dueOn: p.dueOn, closedAt: p.closedAt, mine: p.createdByUserId === actor.userId || access.tenant, total, done, overdue: late.find((l) => l.projectId === p.id)?._count._all ?? 0 };
    }),
  };
}

export async function createProject(actor: TaskActor, input: { name: string; description?: string; dueOn?: string }): Promise<{ ok: true; id: string } | { ok: false; error: ProjectError }> {
  if (!hasTeamScope((await loadTaskScopes(actor)).manage)) return { ok: false, error: "FORBIDDEN" };
  const name = input.name.trim().slice(0, 120);
  if (name.length < 2) return { ok: false, error: "NAME_REQUIRED" };
  if (input.dueOn && !isYmd(input.dueOn)) return { ok: false, error: "INVALID_DUE" };
  const row = await db.taskProject.create({ data: { companyId: actor.companyId, name, description: input.description?.trim().slice(0, 2000) || null, dueOn: input.dueOn ? dayKeyFromYmd(input.dueOn) : null, createdByUserId: actor.userId }, select: { id: true } });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "TASK_PROJECT_CREATED", entityType: "TaskProject", entityId: row.id, afterData: { name } });
  return { ok: true, id: row.id };
}

/** Closes or reopens a project: its creator, or whoever manages the whole company. */
export async function setProjectClosed(actor: TaskActor, id: string, closed: boolean): Promise<{ ok: boolean }> {
  const scopes = await loadTaskScopes(actor);
  if (!hasTeamScope(scopes.manage)) return { ok: false };
  const updated = await db.taskProject.updateMany({ where: { id, companyId: actor.companyId, ...(scopes.manage.tenant ? {} : { createdByUserId: actor.userId }) }, data: { closedAt: closed ? new Date() : null } });
  if (updated.count) await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: closed ? "TASK_PROJECT_CLOSED" : "TASK_PROJECT_REOPENED", entityType: "TaskProject", entityId: id });
  return { ok: updated.count === 1 };
}
