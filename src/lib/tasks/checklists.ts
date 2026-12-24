/**
 * Work checklists: the routine a manager writes for one employee (open the
 * till, clean the counter…), given again every working day. The employee only
 * ticks; the last tick completes the day, and a day left unfinished closes by
 * itself as not completed. Built on recurring tasks (isChecklist), with the
 * same scopes: only someone who manages the employee's tasks may write or see
 * their checklists. Never touches attendance, payroll or deductions.
 */
import { db } from "@/lib/db";
import { isDayOff } from "@/lib/attendance/day-off";
import { logTenantEvent } from "@/lib/auth/audit";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { isYmd, tenantToday, tenantYmd, zonedDateTime } from "@/lib/time/tenant-time";
import { hasTeamScope, loadTaskScopes, scopeCovers, teamEmployeeWhere, type TaskActor } from "./access";
import { createRecurrence, generateRecurringTasks, type RecurrenceError } from "./recurrence";
import { parseChecklist } from "./service";
import { CHECKLIST_GRACE_MS, TASK_LIMITS } from "./workflow";

type Result = { ok: true; id: string } | { ok: false; error: RecurrenceError };

export interface ChecklistInput {
  title: unknown;
  items: unknown;
  /** Chosen days (SUNDAY…); none or all seven: every working day. */
  weekdays?: unknown;
  /** The day's list is due by then ("HH:MM"). */
  dueTime?: unknown;
}

const HISTORY_DAYS = 14;
const DAY_MS = 86_400_000;

function days(value: unknown) {
  const list = [...new Set((Array.isArray(value) ? value : []).map(String))];
  return list.length === 0 || list.length === 7 ? { frequency: "DAILY", weekdays: [] as string[] } : { frequency: "WEEKLY", weekdays: list };
}

/** The same list for one or more people; each gets their own copy to change later. */
export async function createChecklist(actor: TaskActor, input: ChecklistInput & { assigneeEmployeeIds: unknown }, now: Date = new Date()): Promise<Result> {
  return createRecurrence(actor, { title: input.title, checklist: input.items, assigneeEmployeeIds: input.assigneeEmployeeIds, ...days(input.weekdays), dueTime: input.dueTime || "23:59" }, now, { perPerson: true });
}

async function managed(actor: TaskActor, id: string) {
  const rec = await db.taskRecurrence.findFirst({ where: { id, companyId: actor.companyId, isChecklist: true } });
  if (!rec) return null;
  const employee = await db.employee.findFirst({ where: { id: rec.assigneeEmployeeIds[0], companyId: actor.companyId }, select: { id: true, divisionId: true, branchId: true, departmentId: true, userId: true } });
  if (!employee || employee.userId === actor.userId || !scopeCovers((await loadTaskScopes(actor)).manage, employee)) return null;
  return rec;
}

/** Wording, steps, days and time. Today's list follows, keeping what is already ticked. */
export async function editChecklist(actor: TaskActor, id: string, input: ChecklistInput, now: Date = new Date()): Promise<Result> {
  const rec = await managed(actor, id);
  if (!rec) return { ok: false, error: "NOT_FOUND" };
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) return { ok: false, error: "TITLE_REQUIRED" };
  if (title.length > TASK_LIMITS.title) return { ok: false, error: "TITLE_TOO_LONG" };
  const items = parseChecklist(input.items);
  if (items === "too_long") return { ok: false, error: "CHECKLIST_TOO_LONG" };
  if (items.length === 0) return { ok: false, error: "CHECKLIST_REQUIRED" };
  const { frequency, weekdays } = days(input.weekdays);
  const dueTime = String(input.dueTime || "23:59");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(dueTime)) return { ok: false, error: "INVALID_TIME" };
  const timeZone = await getCompanyTimeZone(actor.companyId);
  const today = tenantToday(timeZone, now).ymd;
  await db.$transaction(async (tx) => {
    // Whoever changes it last gives it from now on (the first manager may have left).
    await tx.taskRecurrence.update({ where: { id: rec.id }, data: { title, checklist: items, frequency: frequency as "DAILY" | "WEEKLY", weekdays: weekdays.length ? weekdays.join(",") : null, dueTime, createdByUserId: actor.userId, lastError: null } });
    const task = rec.lastGeneratedYmd === today
      ? await tx.task.findFirst({ where: { companyId: actor.companyId, recurrenceId: rec.id, status: { in: ["ASSIGNED", "IN_PROGRESS", "COMPLETED"] } }, orderBy: { createdAt: "desc" }, select: { id: true } })
      : null;
    if (!task) return;
    await tx.task.update({ where: { id: task.id }, data: { title } }); // Locks it against a tick at the same moment.
    const old = await tx.taskChecklistItem.findMany({ where: { taskId: task.id } });
    await tx.taskChecklistItem.deleteMany({ where: { taskId: task.id } });
    const next = items.map((label, position) => {
      const at = old.findIndex((o) => o.label === label);
      const same = at >= 0 ? old.splice(at, 1)[0] : null;
      return { companyId: actor.companyId, taskId: task.id, label, position, done: same?.done ?? false, doneAt: same?.doneAt ?? null, doneByUserId: same?.doneByUserId ?? null };
    });
    await tx.taskChecklistItem.createMany({ data: next });
    const all = next.every((i) => i.done);
    await tx.task.update({ where: { id: task.id }, data: { dueAt: zonedDateTime(today, dueTime, timeZone), status: all ? "COMPLETED" : next.some((i) => i.done) ? "IN_PROGRESS" : "ASSIGNED", completedAt: all ? now : null } });
  });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "CHECKLIST_EDITED", entityType: "TaskRecurrence", entityId: rec.id, beforeData: { title: rec.title, items: rec.checklist, weekdays: rec.weekdays, dueTime: rec.dueTime }, afterData: { title, items, weekdays, dueTime } });
  if (rec.active) await generateRecurringTasks({ companyId: actor.companyId, now, onlyId: rec.id });
  return { ok: true, id: rec.id };
}

/** Stops the checklist (today's unfinished list goes too) or starts it again. */
export async function setChecklistActive(actor: TaskActor, id: string, active: boolean, now: Date = new Date()): Promise<Result> {
  const rec = await managed(actor, id);
  if (!rec) return { ok: false, error: "NOT_FOUND" };
  await db.$transaction(async (tx) => {
    // Started again the same day: today's list may be given again.
    await tx.taskRecurrence.update({ where: { id: rec.id }, data: { active, lastError: null, ...(active ? { createdByUserId: actor.userId } : {}) } });
    if (!active) {
      const cancelled = await tx.task.updateMany({ where: { companyId: actor.companyId, recurrenceId: rec.id, status: { in: ["ASSIGNED", "IN_PROGRESS"] } }, data: { status: "CANCELLED", cancelledAt: now } });
      if (cancelled.count > 0) await tx.taskRecurrence.update({ where: { id: rec.id }, data: { lastGeneratedYmd: null } });
    }
  });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: active ? "CHECKLIST_RESUMED" : "CHECKLIST_STOPPED", entityType: "TaskRecurrence", entityId: rec.id });
  if (active) await generateRecurringTasks({ companyId: actor.companyId, now, onlyId: rec.id });
  return { ok: true, id: rec.id };
}

/** Checklists of the people the actor manages, with today and the last two weeks. Null: no team. */
export async function listChecklists(actor: TaskActor, filter: { id?: string; employeeId?: string } = {}, now: Date = new Date()) {
  const scopes = await loadTaskScopes(actor);
  const where = teamEmployeeWhere(scopes.manage);
  if (!where || !hasTeamScope(scopes.manage)) return null;
  const recs = await db.taskRecurrence.findMany({
    where: { companyId: actor.companyId, isChecklist: true, ...(filter.id ? { id: filter.id } : {}), ...(filter.employeeId ? { assigneeEmployeeIds: { has: filter.employeeId } } : {}) },
    orderBy: [{ active: "desc" }, { createdAt: "asc" }], take: 1000,
  });
  if (recs.length === 0) return [];
  const [people, tasks, timeZone] = await Promise.all([
    db.employee.findMany({
      where: { companyId: actor.companyId, deletedAt: null, status: "ACTIVE", id: { in: recs.map((r) => r.assigneeEmployeeIds[0]) }, ...where },
      select: { id: true, userId: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branch: { select: { name: true } } },
    }),
    db.task.findMany({
      where: { companyId: actor.companyId, recurrenceId: { in: recs.map((r) => r.id) }, status: { not: "CANCELLED" }, dueAt: { gte: new Date(now.getTime() - HISTORY_DAYS * DAY_MS) } },
      orderBy: { dueAt: "desc" },
      select: { recurrenceId: true, status: true, dueAt: true, checklist: { orderBy: { position: "asc" }, select: { label: true, done: true, doneAt: true } } },
    }),
    getCompanyTimeZone(actor.companyId),
  ]);
  const today = tenantToday(timeZone, now).ymd;
  const byId = new Map(people.map((p) => [p.id, p]));
  return recs.flatMap((r) => {
    const person = byId.get(r.assigneeEmployeeIds[0]);
    // Nobody writes their own checklist.
    if (!person || person.userId === actor.userId) return [];
    const history = tasks.filter((t) => t.recurrenceId === r.id && t.dueAt).map((t) => ({
      ymd: tenantYmd(t.dueAt!, timeZone), done: t.checklist.filter((i) => i.done).length, total: t.checklist.length, items: t.checklist,
      state: t.status === "COMPLETED" ? ("DONE" as const) : t.status === "NOT_COMPLETED" ? ("MISSED" as const) : ("OPEN" as const),
    }));
    return [{
      id: r.id, title: r.title, items: r.checklist, weekdays: r.weekdays?.split(",") ?? [], dueTime: r.dueTime, active: r.active, lastError: r.lastError,
      employee: { id: person.id, name: person.arabicName || person.fullName, nameEn: person.fullName, code: person.employeeCode, jobTitle: person.jobTitle, branch: person.branch?.name ?? null },
      today: history.find((h) => h.ymd === today) ?? null,
      history: history.filter((h) => isYmd(h.ymd) && h.ymd < today),
    }];
  });
}

/** Days that ended: not completed, or cancelled when it turned out to be a day off. */
export async function closePastChecklists(params: { companyId?: string; now?: Date } = {}) {
  const now = params.now ?? new Date();
  const open = await db.task.findMany({
    where: { ...(params.companyId ? { companyId: params.companyId } : {}), isChecklist: true, status: { in: ["ASSIGNED", "IN_PROGRESS"] }, dueAt: { lte: new Date(now.getTime() - CHECKLIST_GRACE_MS) } },
    select: { id: true, companyId: true, status: true, dueAt: true, assigneeEmployeeId: true }, take: 1000,
  });
  for (const task of open) {
    const ymd = tenantYmd(task.dueAt!, await getCompanyTimeZone(task.companyId));
    const off = task.status === "ASSIGNED" && (await isDayOff(task.companyId, task.assigneeEmployeeId, ymd));
    await db.task.updateMany({ where: { id: task.id, status: task.status }, data: off ? { status: "CANCELLED", cancelledAt: now } : { status: "NOT_COMPLETED" } });
  }
  return { closed: open.length };
}
