/**
 * Task templates (reusable content) and recurring tasks (the same task given
 * again daily, on chosen weekdays, or on a day of the month). Generation runs
 * once per company day per schedule and is safe to repeat: each schedule is
 * claimed for the day before its tasks are created. It is triggered when task
 * lists or the staff app open (there is no server scheduler yet), so the day's
 * tasks appear as soon as anyone in the company uses the app that day.
 */
import type { TaskFrequency, TaskPriority } from "@prisma/client";
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { isYmd, tenantToday, weekdayOfYmd, zonedDateTime } from "@/lib/time/tenant-time";
import { isDayOff } from "@/lib/attendance/day-off";
import { loadTaskScopes, scopeCovers, type TaskActor } from "./access";
import { createTasks, parseChecklist, type TaskError } from "./service";
import { TASK_LIMITS, TASK_PRIORITIES } from "./workflow";

const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"] as const;
export const FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY"] as const;

export type RecurrenceError = TaskError | "NAME_REQUIRED" | "NAME_TAKEN" | "INVALID_FREQUENCY" | "WEEKDAYS_REQUIRED" | "INVALID_MONTH_DAY" | "INVALID_TIME" | "INVALID_DATES";
type Result<T = { id: string }> = ({ ok: true } & T) | { ok: false; error: RecurrenceError };

const text = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

// ─── Templates ───────────────────────────────────────────────────────────

export async function createTemplate(actor: TaskActor, input: { name: unknown; title: unknown; description?: unknown; priority?: unknown; checklist?: unknown; requiresPhoto?: unknown }): Promise<Result> {
  const name = text(input.name, 80);
  const title = text(input.title, TASK_LIMITS.title);
  if (!name) return { ok: false, error: "NAME_REQUIRED" };
  if (!title) return { ok: false, error: "TITLE_REQUIRED" };
  const priority = (input.priority ? String(input.priority) : "MEDIUM") as TaskPriority;
  if (!(TASK_PRIORITIES as readonly string[]).includes(priority)) return { ok: false, error: "INVALID_PRIORITY" };
  const checklist = parseChecklist(input.checklist);
  if (checklist === "too_long") return { ok: false, error: "CHECKLIST_TOO_LONG" };
  if (await db.taskTemplate.findFirst({ where: { companyId: actor.companyId, name }, select: { id: true } })) return { ok: false, error: "NAME_TAKEN" };
  const template = await db.taskTemplate.create({
    data: { companyId: actor.companyId, name, title, description: text(input.description, TASK_LIMITS.description) || null, priority, checklist, requiresPhoto: input.requiresPhoto === true || input.requiresPhoto === "on", createdByUserId: actor.userId },
    select: { id: true },
  });
  return { ok: true, id: template.id };
}

/** Templates anyone who gives tasks in the company can use. */
export async function listTemplates(companyId: string) {
  return db.taskTemplate.findMany({ where: { companyId }, orderBy: { name: "asc" }, take: 200, select: { id: true, name: true, title: true, description: true, priority: true, checklist: true, requiresPhoto: true, createdByUserId: true } });
}

/** Its creator, or a company-wide task manager, may delete a template. */
export async function deleteTemplate(actor: TaskActor, id: string): Promise<Result> {
  const template = await db.taskTemplate.findFirst({ where: { id, companyId: actor.companyId }, select: { id: true, name: true, createdByUserId: true } });
  if (!template) return { ok: false, error: "NOT_FOUND" };
  if (template.createdByUserId !== actor.userId && !(await loadTaskScopes(actor)).manage.tenant) return { ok: false, error: "FORBIDDEN" };
  await db.taskTemplate.delete({ where: { id: template.id } });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "TASK_TEMPLATE_DELETED", entityType: "TaskTemplate", entityId: template.id, beforeData: { name: template.name } });
  return { ok: true, id: template.id };
}

/** Schedules the actor set up, or that cover people the actor manages. */
export async function listRecurrences(actor: TaskActor) {
  const scopes = await loadTaskScopes(actor);
  const all = await db.taskRecurrence.findMany({ where: { companyId: actor.companyId, isChecklist: false }, orderBy: [{ active: "desc" }, { createdAt: "desc" }], take: 300 });
  const ids = [...new Set(all.flatMap((r) => r.assigneeEmployeeIds))];
  const people = new Map((await db.employee.findMany({ where: { id: { in: ids }, companyId: actor.companyId }, select: { id: true, fullName: true, arabicName: true, divisionId: true, branchId: true, departmentId: true } })).map((p) => [p.id, p]));
  return all
    .filter((r) => r.createdByUserId === actor.userId || scopes.manage.tenant || (r.assigneeEmployeeIds.length > 0 && r.assigneeEmployeeIds.every((id) => people.has(id) && scopeCovers(scopes.manage, people.get(id)!))))
    .map((r) => ({ ...r, people: r.assigneeEmployeeIds.map((id) => people.get(id)).filter((p) => p !== undefined) }));
}

// ─── Schedules ───────────────────────────────────────────────────────────

export interface RecurrenceInput {
  title: unknown;
  description?: unknown;
  priority?: unknown;
  checklist?: unknown;
  requiresPhoto?: unknown;
  assigneeEmployeeIds: unknown;
  frequency: unknown;
  weekdays?: unknown;
  monthDay?: unknown;
  dueTime?: unknown;
  startYmd?: unknown;
  endYmd?: unknown;
}

/** Days a schedule runs: from its start, until its end, on its pattern. */
export function runsOn(rec: { frequency: TaskFrequency; weekdays: string | null; monthDay: number | null; startYmd: string; endYmd: string | null }, ymd: string) {
  if (ymd < rec.startYmd || (rec.endYmd && ymd > rec.endYmd)) return false;
  if (rec.frequency === "DAILY") return true;
  if (rec.frequency === "WEEKLY") return (rec.weekdays ?? "").split(",").includes(WEEKDAYS[weekdayOfYmd(ymd)]);
  return Number(ymd.slice(8, 10)) === rec.monthDay;
}

/** `perPerson`: work checklists, one schedule for each employee so each can be changed alone. */
export async function createRecurrence(actor: TaskActor, input: RecurrenceInput, now: Date = new Date(), options: { perPerson?: boolean } = {}): Promise<Result> {
  const title = text(input.title, TASK_LIMITS.title + 1);
  if (!title) return { ok: false, error: "TITLE_REQUIRED" };
  if (title.length > TASK_LIMITS.title) return { ok: false, error: "TITLE_TOO_LONG" };
  const priority = (input.priority ? String(input.priority) : "MEDIUM") as TaskPriority;
  if (!(TASK_PRIORITIES as readonly string[]).includes(priority)) return { ok: false, error: "INVALID_PRIORITY" };
  const checklist = parseChecklist(input.checklist);
  if (checklist === "too_long") return { ok: false, error: "CHECKLIST_TOO_LONG" };
  if (options.perPerson && checklist.length === 0) return { ok: false, error: "CHECKLIST_REQUIRED" };
  const frequency = String(input.frequency ?? "") as TaskFrequency;
  if (!(FREQUENCIES as readonly string[]).includes(frequency)) return { ok: false, error: "INVALID_FREQUENCY" };
  const weekdays = (Array.isArray(input.weekdays) ? input.weekdays : String(input.weekdays ?? "").split(",")).map(String).filter((d) => (WEEKDAYS as readonly string[]).includes(d));
  if (frequency === "WEEKLY" && weekdays.length === 0) return { ok: false, error: "WEEKDAYS_REQUIRED" };
  const monthDay = Number(input.monthDay);
  if (frequency === "MONTHLY" && !(Number.isInteger(monthDay) && monthDay >= 1 && monthDay <= 28)) return { ok: false, error: "INVALID_MONTH_DAY" };
  const dueTime = input.dueTime ? String(input.dueTime) : "17:00";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(dueTime)) return { ok: false, error: "INVALID_TIME" };
  const timeZone = await getCompanyTimeZone(actor.companyId);
  const today = tenantToday(timeZone, now).ymd;
  const startYmd = isYmd(input.startYmd) ? input.startYmd : today;
  const endYmd = isYmd(input.endYmd) ? input.endYmd : null;
  if (startYmd < today || (endYmd && endYmd < startYmd)) return { ok: false, error: "INVALID_DATES" };

  const ids = [...new Set((Array.isArray(input.assigneeEmployeeIds) ? input.assigneeEmployeeIds : [input.assigneeEmployeeIds]).map(String).filter(Boolean))];
  if (ids.length === 0) return { ok: false, error: "NO_ASSIGNEE" };
  if (ids.length > TASK_LIMITS.assigneesPerBatch) return { ok: false, error: "TOO_MANY_ASSIGNEES" };
  const employees = await db.employee.findMany({ where: { id: { in: ids }, companyId: actor.companyId, deletedAt: null, status: "ACTIVE" }, select: { id: true, userId: true, divisionId: true, branchId: true, departmentId: true } });
  if (employees.length !== ids.length) return { ok: false, error: "EMPLOYEE_NOT_FOUND" };
  const scopes = await loadTaskScopes(actor);
  if (employees.some((e) => !scopeCovers(scopes.manage, e))) return { ok: false, error: "OUT_OF_SCOPE" };
  if (employees.some((e) => !e.userId)) return { ok: false, error: "EMPLOYEE_NO_LOGIN" };

  const recs = await db.$transaction((options.perPerson ? ids.map((id) => [id]) : [ids]).map((people) => db.taskRecurrence.create({
    data: {
      isChecklist: options.perPerson ?? false,
      companyId: actor.companyId, title, description: text(input.description, TASK_LIMITS.description) || null, priority, checklist,
      requiresPhoto: input.requiresPhoto === true || input.requiresPhoto === "on", assigneeEmployeeIds: people, frequency,
      weekdays: frequency === "WEEKLY" ? weekdays.join(",") : null, monthDay: frequency === "MONTHLY" ? monthDay : null,
      dueTime, startYmd, endYmd, createdByUserId: actor.userId,
    },
    select: { id: true },
  })));
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: options.perPerson ? "CHECKLIST_CREATED" : "TASK_RECURRENCE_CREATED", entityType: "TaskRecurrence", entityId: recs[0].id, afterData: { title, frequency, weekdays, monthDay, dueTime, startYmd, endYmd, assignees: ids.length } });
  // Today's tasks right away, when today is one of its days.
  for (const rec of recs) await generateRecurringTasks({ companyId: actor.companyId, now, onlyId: rec.id });
  return { ok: true, id: recs[0].id };
}

/** Pause, resume or end a schedule (its creator, or anyone managing all its people). */
export async function setRecurrenceActive(actor: TaskActor, id: string, active: boolean): Promise<Result> {
  const rec = await db.taskRecurrence.findFirst({ where: { id, companyId: actor.companyId }, select: { id: true, createdByUserId: true, assigneeEmployeeIds: true } });
  if (!rec) return { ok: false, error: "NOT_FOUND" };
  if (rec.createdByUserId !== actor.userId) {
    const scopes = await loadTaskScopes(actor);
    const people = await db.employee.findMany({ where: { id: { in: rec.assigneeEmployeeIds }, companyId: actor.companyId }, select: { id: true, divisionId: true, branchId: true, departmentId: true } });
    if (!scopes.manage.tenant && !people.every((p) => scopeCovers(scopes.manage, p))) return { ok: false, error: "FORBIDDEN" };
  }
  await db.taskRecurrence.update({ where: { id: rec.id }, data: { active, lastError: null } });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: active ? "TASK_RECURRENCE_RESUMED" : "TASK_RECURRENCE_PAUSED", entityType: "TaskRecurrence", entityId: rec.id });
  return { ok: true, id: rec.id };
}

/**
 * Creates today's tasks for every schedule due today that has not run today.
 * The tasks are given in the name of the manager who set the schedule up, and
 * only to people that manager may still assign to.
 */
export async function generateRecurringTasks(params: { companyId?: string; now?: Date; onlyId?: string; /** Only this person's work checklists. */ checklistsOf?: string; limit?: number } = {}) {
  const now = params.now ?? new Date();
  // One company: leave out what already ran today, so a long list never hides the rest.
  const pending = params.companyId ? tenantToday(await getCompanyTimeZone(params.companyId), now).ymd : null;
  const schedules = await db.taskRecurrence.findMany({
    where: { active: true, ...(pending ? { OR: [{ lastGeneratedYmd: null }, { lastGeneratedYmd: { not: pending } }] } : {}), ...(params.companyId ? { companyId: params.companyId } : {}), ...(params.onlyId ? { id: params.onlyId } : {}), ...(params.checklistsOf ? { isChecklist: true, assigneeEmployeeIds: { has: params.checklistsOf } } : {}) },
    take: params.limit ?? 2000,
  });
  const zones = new Map<string, string>();
  let created = 0;
  for (const rec of schedules) {
    if (!zones.has(rec.companyId)) zones.set(rec.companyId, await getCompanyTimeZone(rec.companyId));
    const timeZone = zones.get(rec.companyId)!;
    const today = tenantToday(timeZone, now).ymd;
    if (rec.lastGeneratedYmd === today || !runsOn(rec, today)) continue;
    // No list on a day off (looked at again if they do come in).
    if (rec.isChecklist && (await isDayOff(rec.companyId, rec.assigneeEmployeeIds[0], today))) continue;
    // Claim the day first so two runs at once cannot both create the tasks.
    const claimed = await db.taskRecurrence.updateMany({ where: { id: rec.id, OR: [{ lastGeneratedYmd: null }, { lastGeneratedYmd: { not: today } }] }, data: { lastGeneratedYmd: today } });
    if (claimed.count !== 1) continue;

    const creator = await db.user.findFirst({ where: { id: rec.createdByUserId, companyId: rec.companyId, status: "ACTIVE", deletedAt: null }, select: { id: true, role: true, email: true } });
    if (!creator) {
      await db.taskRecurrence.update({ where: { id: rec.id }, data: { lastError: "MANAGER_INACTIVE" } });
      continue;
    }
    const actor: TaskActor = { companyId: rec.companyId, userId: creator.id, role: creator.role, email: creator.email };
    // People who left or lost their login are skipped; the rest still get the task.
    const active = await db.employee.findMany({ where: { id: { in: rec.assigneeEmployeeIds }, companyId: rec.companyId, deletedAt: null, status: "ACTIVE", userId: { not: null } }, select: { id: true } });
    if (active.length === 0) {
      await db.taskRecurrence.update({ where: { id: rec.id }, data: { lastError: "NO_ASSIGNEE" } });
      continue;
    }
    const result = await createTasks(actor, {
      title: rec.title, description: rec.description, priority: rec.priority, checklist: rec.checklist, requiresPhoto: rec.requiresPhoto,
      assigneeEmployeeIds: active.map((e) => e.id), dueAt: zonedDateTime(today, rec.dueTime, timeZone),
    }, now, { recurrenceId: rec.id, allowPastDue: true, isChecklist: rec.isChecklist, silent: rec.isChecklist && !params.onlyId });
    await db.taskRecurrence.update({ where: { id: rec.id }, data: { lastError: result.ok ? null : result.error } });
    if (result.ok) created += result.ids.length;
  }
  return { created };
}
