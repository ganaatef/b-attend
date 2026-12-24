/**
 * Tasks: a manager gives work to one or several employees (one accountable
 * task each); the employee starts it, ticks its checklist and reports back
 * "done" or "not done" with how it went and up to 5 photos/files; a manager
 * in scope approves the report or asks for changes. Every step is written to
 * TaskEvent and the manager-side decisions to the audit log. Notifications
 * reuse notifyUsers (in-app + push). Nothing here reads or writes attendance
 * or payroll.
 */
import { randomUUID } from "node:crypto";
import type { Prisma, TaskOutcome, TaskPriority, TaskStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { notifyUsers } from "@/lib/notifications/push";
import { ATTACHMENT_PURPOSE, isUploadedFile, prepareUpload, storeAttachment, type PreparedFile, type UploadError } from "@/lib/files/attachments";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { addDaysYmd, tenantDayBounds, tenantToday } from "@/lib/time/tenant-time";
import {
  OPEN_TASK_STATUSES,
  CLOSED_TASK_STATUSES,
  TASK_LIMITS,
  TASK_PRIORITIES,
  TASK_REMINDER_LEAD_MS,
  TASK_STATUSES,
  TASK_TRANSITIONS,
  WORKING_TASK_STATUSES,
  approvalTarget,
  availableActions,
  CHECKLIST_GRACE_MS,
  canEditChecklist,
  canTransition,
  checklistOpen,
  isOverdue,
  type TaskAction,
} from "./workflow";
import { hasTeamScope, loadTaskScopes, mergeScopes, relationTo, scopeCovers, teamEmployeeWhere, teamTaskWhere, type TaskActor } from "./access";

export type TaskError =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "OUT_OF_SCOPE"
  | "EMPLOYEE_NOT_FOUND"
  | "EMPLOYEE_NO_LOGIN"
  | "NO_ASSIGNEE"
  | "TOO_MANY_ASSIGNEES"
  | "TITLE_REQUIRED"
  | "TITLE_TOO_LONG"
  | "DESCRIPTION_TOO_LONG"
  | "COMMENT_REQUIRED"
  | "COMMENT_TOO_LONG"
  | "INVALID_PRIORITY"
  | "INVALID_DUE"
  | "DUE_IN_PAST"
  | "INVALID_OUTCOME"
  | "CHECKLIST_TOO_LONG"
  | "CHECKLIST_REQUIRED"
  | "CHECKLIST_INCOMPLETE"
  | "PHOTO_REQUIRED"
  | "TOO_MANY_FILES"
  | "INVALID_TRANSITION"
  | "CONFLICT"
  | "WAITING_FOR_OTHER"
  | "PROJECT_NOT_FOUND"
  | "TASK_CLOSED"
  | UploadError;

export type TaskResult<T = { id: string }> = ({ ok: true } & T) | { ok: false; error: TaskError };

const fail = (error: TaskError) => ({ ok: false as const, error });

const ASSIGNEE_SELECT = {
  id: true,
  fullName: true,
  arabicName: true,
  employeeCode: true,
  userId: true,
  branch: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  division: { select: { id: true, name: true } },
} as const;

const FILE_SELECT = { attachment: { select: { id: true, fileName: true, mimeType: true } } } as const;

// ─── Notifications ───────────────────────────────────────────────────────

export const TASK_NOTIFICATION_EVENTS = [
  "TASK_ASSIGNED",
  "TASK_DUE_SOON",
  "TASK_SUBMITTED",
  "TASK_CHANGES_REQUESTED",
  "TASK_APPROVED",
  "TASK_CLOSED_NOT_DONE",
  "TASK_CANCELLED",
  "TASK_COMMENTED",
  "TASK_EDITED",
] as const;
export type TaskNotificationEvent = (typeof TASK_NOTIFICATION_EVENTS)[number];

/** Link a notification opens: the assignee's view or the manager's. */
export function taskLink(taskId: string, forAssignee: boolean) {
  return forAssignee ? `/my-tasks/${taskId}` : `/tasks/${taskId}`;
}

async function notify(
  companyId: string,
  userIds: Array<string | null | undefined>,
  event: TaskNotificationEvent,
  task: { id: string; title: string },
  extra: { comment?: string | null; outcome?: TaskOutcome | null; forAssignee: boolean },
) {
  const recipients = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (recipients.length === 0) return;
  await notifyUsers(
    recipients.map((userId) => ({
      companyId,
      userId,
      eventType: event,
      title: task.title,
      body: JSON.stringify({ taskId: task.id, ...(extra.comment ? { comment: extra.comment.slice(0, 280) } : {}), ...(extra.outcome ? { outcome: extra.outcome } : {}) }),
      link: taskLink(task.id, extra.forAssignee),
    })),
  );
}

// ─── Input checks ────────────────────────────────────────────────────────

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
}

function parseDue(value: unknown): Date | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "invalid" : date;
}

/** Checklist steps from a list or from text with one step per line. */
export function parseChecklist(value: unknown): string[] | "too_long" {
  const raw = Array.isArray(value) ? value.map(String) : typeof value === "string" ? value.split("\n") : [];
  const items = raw.map((item) => item.replace(/^\s*[-*•]\s*/, "").trim()).filter(Boolean);
  if (items.length > TASK_LIMITS.checklistItems || items.some((item) => item.length > TASK_LIMITS.checklistLabel)) return "too_long";
  return items;
}

/** Uploaded files from a form value (one or several), empty entries dropped. */
function asFiles(value: unknown): unknown[] {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.filter((item) => isUploadedFile(item) && item.size > 0);
}

async function prepareAll(files: unknown[]): Promise<{ ok: true; files: PreparedFile[] } | { ok: false; error: TaskError }> {
  if (files.length > TASK_LIMITS.filesPerReport) return { ok: false, error: "TOO_MANY_FILES" };
  const prepared: PreparedFile[] = [];
  for (const file of files) {
    const result = await prepareUpload(file);
    if (!result.ok) return { ok: false, error: result.code };
    prepared.push(result.file);
  }
  return { ok: true, files: prepared };
}

// ─── Create ──────────────────────────────────────────────────────────────

export interface CreateTaskInput {
  title: unknown;
  description?: unknown;
  priority?: unknown;
  /** ISO instant (the form converts the manager's local time with the company zone). */
  dueAt?: unknown;
  /** One employee id, or several: one accountable task is created for each. */
  assigneeEmployeeId?: unknown;
  assigneeEmployeeIds?: unknown;
  /** Steps, one per line (or a list). */
  checklist?: unknown;
  requiresPhoto?: unknown;
  /** The manager's brief: photo or PDF (up to 5). */
  file?: unknown;
  files?: unknown;
  projectId?: unknown;
  /** A task that must be completed before this one can start. */
  dependsOnId?: unknown;
}

/** Internal: used when a recurring schedule generates the day's tasks. */
export interface CreateTaskOptions {
  recurrenceId?: string;
  /** A schedule run late in the day may create a task whose due time has passed. */
  allowPastDue?: boolean;
  /** One day of a work checklist. */
  isChecklist?: boolean;
  /** Nobody is told: the day's list is simply there. */
  silent?: boolean;
}

export async function createTasks(actor: TaskActor, input: CreateTaskInput, now: Date = new Date(), options: CreateTaskOptions = {}): Promise<TaskResult<{ ids: string[]; id: string }>> {
  const title = cleanText(input.title);
  const description = cleanText(input.description);
  if (!title) return fail("TITLE_REQUIRED");
  if (title.length > TASK_LIMITS.title) return fail("TITLE_TOO_LONG");
  if (description.length > TASK_LIMITS.description) return fail("DESCRIPTION_TOO_LONG");
  const priority = (input.priority ? String(input.priority) : "MEDIUM") as TaskPriority;
  if (!(TASK_PRIORITIES as readonly string[]).includes(priority)) return fail("INVALID_PRIORITY");
  const dueAt = parseDue(input.dueAt);
  if (dueAt === "invalid") return fail("INVALID_DUE");
  // A few minutes of slack for slow forms; a due time clearly in the past is a mistake.
  if (dueAt && !options.allowPastDue && dueAt.getTime() < now.getTime() - 5 * 60_000) return fail("DUE_IN_PAST");
  const checklist = parseChecklist(input.checklist);
  if (checklist === "too_long") return fail("CHECKLIST_TOO_LONG");
  const requiresPhoto = input.requiresPhoto === true || input.requiresPhoto === "on" || input.requiresPhoto === "true";

  const rawIds = [
    ...(Array.isArray(input.assigneeEmployeeIds) ? input.assigneeEmployeeIds : input.assigneeEmployeeIds ? [input.assigneeEmployeeIds] : []),
    ...(input.assigneeEmployeeId ? [input.assigneeEmployeeId] : []),
  ].map(String).filter(Boolean);
  const employeeIds = [...new Set(rawIds)];
  if (employeeIds.length === 0) return fail("NO_ASSIGNEE");
  if (employeeIds.length > TASK_LIMITS.assigneesPerBatch) return fail("TOO_MANY_ASSIGNEES");

  const employees = await db.employee.findMany({
    where: { id: { in: employeeIds }, companyId: actor.companyId, deletedAt: null, status: "ACTIVE" },
    select: { id: true, userId: true, divisionId: true, branchId: true, departmentId: true },
  });
  if (employees.length !== employeeIds.length) return fail("EMPLOYEE_NOT_FOUND");
  const scopes = await loadTaskScopes(actor);
  // All or nothing: one person outside the manager's scope refuses the batch.
  if (employees.some((employee) => !scopeCovers(scopes.manage, employee))) return fail("OUT_OF_SCOPE");
  // Each employee must be able to sign in to see and answer the task.
  if (employees.some((employee) => !employee.userId)) return fail("EMPLOYEE_NO_LOGIN");

  const projectId = cleanText(input.projectId) || null;
  if (projectId && !(await db.taskProject.findFirst({ where: { id: projectId, companyId: actor.companyId, closedAt: null }, select: { id: true } }))) return fail("PROJECT_NOT_FOUND");
  const dependsOnId = cleanText(input.dependsOnId) || null;
  if (dependsOnId) {
    const before = await db.task.findFirst({ where: { id: dependsOnId, companyId: actor.companyId }, select: { assigneeEmployeeId: true, divisionId: true, branchId: true, departmentId: true } });
    if (!before || !scopeCovers(mergeScopes(scopes.view, scopes.manage), before)) return fail("NOT_FOUND");
  }

  const brief = await prepareAll(asFiles(input.files ?? input.file));
  if (!brief.ok) return fail(brief.error);

  const batchId = employees.length > 1 ? randomUUID() : null;
  const created = await db.$transaction(async (tx) => {
    // Brief files are stored once and shared by every task of the batch.
    const attachmentIds: string[] = [];
    for (const file of brief.files) {
      attachmentIds.push((await storeAttachment(tx, { companyId: actor.companyId, employeeId: employees.length === 1 ? employees[0].id : null, uploadedById: actor.userId, purpose: ATTACHMENT_PURPOSE.TASK_FILE, file })).id);
    }
    const tasks: Array<{ id: string; title: string; userId: string | null; employeeId: string }> = [];
    for (const employee of employees) {
      const task = await tx.task.create({
        data: {
          companyId: actor.companyId,
          title,
          description: description || null,
          priority,
          dueAt,
          requiresPhoto,
          assigneeEmployeeId: employee.id,
          assigneeUserId: employee.userId,
          divisionId: employee.divisionId,
          branchId: employee.branchId,
          departmentId: employee.departmentId,
          createdByUserId: actor.userId,
          batchId,
          recurrenceId: options.recurrenceId ?? null,
          isChecklist: options.isChecklist ?? false,
          projectId,
          dependsOnId,
          checklist: { create: checklist.map((label, position) => ({ companyId: actor.companyId, label, position })) },
          files: { create: attachmentIds.map((attachmentId) => ({ companyId: actor.companyId, attachmentId })) },
        },
        select: { id: true, title: true },
      });
      await tx.taskEvent.create({ data: { companyId: actor.companyId, taskId: task.id, type: "CREATED", actorUserId: actor.userId, toStatus: "ASSIGNED" } });
      tasks.push({ ...task, userId: employee.userId, employeeId: employee.id });
    }
    return tasks;
  });

  // The checklist itself is in the audit log; its daily copies would only fill it.
  if (!options.isChecklist) await logTenantEvent({
    companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email,
    action: "TASK_CREATED", entityType: "Task", entityId: created[0].id,
    afterData: { taskIds: created.map((task) => task.id), assigneeEmployeeIds: created.map((task) => task.employeeId), priority, dueAt: dueAt?.toISOString() ?? null, checklist: checklist.length, requiresPhoto },
  });
  if (!options.silent) for (const task of created) await notify(actor.companyId, [task.userId], "TASK_ASSIGNED", task, { forAssignee: true });
  return { ok: true, id: created[0].id, ids: created.map((task) => task.id) };
}

/** One task for one employee (kept for callers that create a single task). */
export async function createTask(actor: TaskActor, input: CreateTaskInput, now: Date = new Date()): Promise<TaskResult> {
  const result = await createTasks(actor, input, now);
  return result.ok ? { ok: true, id: result.id } : result;
}

// ─── Read ────────────────────────────────────────────────────────────────

export interface TaskFilters {
  employeeId?: string;
  divisionId?: string;
  departmentId?: string;
  branchId?: string;
  status?: string;
  priority?: string;
  projectId?: string;
  /** overdue | today | week | none */
  due?: string;
  /** YYYY-MM: only tasks due in this month. */
  month?: string;
  /** Show closed tasks too (default: open only, unless a status is chosen). */
  includeClosed?: boolean;
}

/** The tasks a manager may see, filtered. Null when the actor has no team scope. */
export async function listTeamTasks(actor: TaskActor, filters: TaskFilters = {}, now: Date = new Date()) {
  const scopes = await loadTaskScopes(actor);
  const scope = mergeScopes(scopes.view, scopes.manage);
  const base = teamTaskWhere(scope);
  if (!base) return null;
  const timeZone = await getCompanyTimeZone(actor.companyId);
  // Work checklists have their own page: their daily copies would bury the tasks.
  const and: Prisma.TaskWhereInput[] = [{ companyId: actor.companyId, isChecklist: false }, base];
  if (filters.employeeId) and.push({ assigneeEmployeeId: filters.employeeId });
  if (filters.divisionId) and.push({ divisionId: filters.divisionId });
  if (filters.departmentId) and.push({ departmentId: filters.departmentId });
  if (filters.branchId) and.push({ branchId: filters.branchId });
  if (filters.projectId) and.push({ projectId: filters.projectId });
  if (filters.priority && (TASK_PRIORITIES as readonly string[]).includes(filters.priority)) and.push({ priority: filters.priority as TaskPriority });
  if (filters.status && (TASK_STATUSES as readonly string[]).includes(filters.status)) and.push({ status: filters.status as TaskStatus });
  else if (!filters.includeClosed) and.push({ status: { in: [...OPEN_TASK_STATUSES] } });
  if (filters.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month)) {
    const next = addDaysYmd(`${filters.month}-28`, 4).slice(0, 7);
    and.push({ dueAt: { gte: tenantDayBounds(`${filters.month}-01`, timeZone).start, lt: tenantDayBounds(`${next}-01`, timeZone).start } });
  }
  const dueWhere = dueFilter(filters.due, now, timeZone);
  if (dueWhere) and.push(dueWhere);

  const [tasks, summary] = await Promise.all([
    db.task.findMany({
      where: { AND: and },
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 300,
      select: {
        id: true, title: true, priority: true, status: true, dueAt: true, createdAt: true, submittedAt: true, lastOutcome: true,
        divisionId: true, branchId: true, departmentId: true, assigneeUserId: true,
        project: { select: { id: true, name: true } },
        dependsOn: { select: { title: true, status: true } },
        assignee: { select: ASSIGNEE_SELECT },
        checklist: { select: { done: true } },
      },
    }),
    teamSummary(actor.companyId, base, now),
  ]);
  return {
    tasks: tasks.map(({ checklist, ...task }) => ({ ...task, overdue: isOverdue(task, now), checklistDone: checklist.filter((item) => item.done).length, checklistTotal: checklist.length })),
    summary,
    canManage: hasTeamScope(scopes.manage),
    scope,
    timeZone,
  };
}

function dueFilter(due: string | undefined, now: Date, timeZone: string): Prisma.TaskWhereInput | null {
  switch (due) {
    case "overdue":
      return { dueAt: { lt: now }, status: { in: [...WORKING_TASK_STATUSES] } };
    case "today": {
      const { start, end } = tenantDayBounds(tenantToday(timeZone, now).ymd, timeZone);
      return { dueAt: { gte: start, lt: end } };
    }
    case "week": {
      const today = tenantToday(timeZone, now).ymd;
      return { dueAt: { gte: tenantDayBounds(today, timeZone).start, lt: tenantDayBounds(addDaysYmd(today, 6), timeZone).end } };
    }
    case "none":
      return { dueAt: null };
    default:
      return null;
  }
}

async function teamSummary(companyId: string, base: Prisma.TaskWhereInput, now: Date) {
  const where = { AND: [{ companyId, isChecklist: false }, base] };
  const [byStatus, overdue] = await Promise.all([
    db.task.groupBy({ by: ["status"], where, _count: { _all: true } }),
    db.task.count({ where: { AND: [{ companyId, isChecklist: false }, base, { dueAt: { lt: now }, status: { in: [...WORKING_TASK_STATUSES] } }] } }),
  ]);
  const count = (status: TaskStatus) => byStatus.find((row) => row.status === status)?._count._all ?? 0;
  return {
    open: count("ASSIGNED") + count("IN_PROGRESS") + count("CHANGES_REQUESTED"),
    inProgress: count("IN_PROGRESS"),
    awaitingReview: count("SUBMITTED"),
    changesRequested: count("CHANGES_REQUESTED"),
    completed: count("COMPLETED"),
    notCompleted: count("NOT_COMPLETED"),
    overdue,
  };
}

/** The signed-in employee's own tasks (open first, then the last 30 closed) and today's checklists. */
export async function listMyTasks(actor: TaskActor, now: Date = new Date()) {
  const mine = { companyId: actor.companyId, assigneeUserId: actor.userId };
  const where = { ...mine, isChecklist: false };
  const select = { id: true, title: true, priority: true, status: true, dueAt: true, createdAt: true, updatedAt: true, lastOutcome: true, checklist: { select: { done: true } } } as const;
  const [open, closed, checklists] = await Promise.all([
    db.task.findMany({ where: { ...where, status: { in: [...OPEN_TASK_STATUSES] } }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 200, select }),
    db.task.findMany({ where: { ...where, status: { in: [...CLOSED_TASK_STATUSES] } }, orderBy: { updatedAt: "desc" }, take: 30, select }),
    db.task.findMany({
      where: { ...mine, isChecklist: true, status: { in: ["ASSIGNED", "IN_PROGRESS", "COMPLETED"] }, dueAt: { gt: new Date(now.getTime() - CHECKLIST_GRACE_MS) } },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }], take: 20,
      select: { ...select, checklist: { orderBy: { position: "asc" }, select: { id: true, label: true, done: true } } },
    }),
  ]);
  const mark = <T extends { status: TaskStatus; dueAt: Date | null; checklist: Array<{ done: boolean }> }>(rows: T[]) =>
    rows.map(({ checklist, ...task }) => ({ ...task, overdue: isOverdue(task, now), checklistDone: checklist.filter((item) => item.done).length, checklistTotal: checklist.length }));
  return { open: mark(open), closed: mark(closed), checklists: checklists.map((task) => ({ ...task, overdue: isOverdue(task, now) })) };
}

/** One task with its history, or null if the actor may not see it. */
export async function getTask(actor: TaskActor, taskId: string, now: Date = new Date()) {
  const task = await db.task.findFirst({
    where: { id: taskId, companyId: actor.companyId },
    include: {
      assignee: { select: ASSIGNEE_SELECT },
      project: { select: { id: true, name: true } },
      dependsOn: { select: { id: true, title: true, status: true } },
      dependents: { select: { id: true, title: true, status: true } },
      checklist: { orderBy: { position: "asc" } },
      files: { where: { eventId: null }, orderBy: { createdAt: "asc" }, select: FILE_SELECT },
      events: { orderBy: { createdAt: "asc" }, include: { files: { orderBy: { createdAt: "asc" }, select: FILE_SELECT } } },
    },
  });
  if (!task) return null;
  const scopes = await loadTaskScopes(actor);
  const relation = relationTo(scopes, actor, task);
  if (!relation.viewer) return null;
  const userIds = [...new Set([task.createdByUserId, task.reviewedByUserId, ...task.events.map((event) => event.actorUserId)].filter((id): id is string => Boolean(id)))];
  const users = await db.user.findMany({ where: { id: { in: userIds }, companyId: actor.companyId }, select: { id: true, name: true } });
  return {
    task: { ...task, overdue: isOverdue(task, now) },
    relation,
    // A checklist is only ticked: nothing to start, report or review.
    actions: task.isChecklist ? [] : availableActions(task.status, relation),
    canChecklist: relation.assignee && (task.isChecklist ? checklistOpen(task, now) : canEditChecklist(task.status)),
    names: Object.fromEntries(users.map((user) => [user.id, user.name])) as Record<string, string>,
  };
}

// ─── Change ──────────────────────────────────────────────────────────────

export interface TransitionInput {
  action: TaskAction;
  comment?: unknown;
  /** Submit only: DONE (default) or NOT_DONE. */
  outcome?: unknown;
  /** Submit only: photos / files as proof (up to 5). */
  file?: unknown;
  files?: unknown;
}

/**
 * Moves a task: start/submit by the assignee; approve/request changes/cancel
 * by a manager in scope (never on their own task). The status is updated only
 * if it is still the one the decision was made on, so two people acting at
 * once cannot both win.
 */
export async function transitionTask(actor: TaskActor, taskId: string, input: TransitionInput, now: Date = new Date()): Promise<TaskResult<{ id: string; status: TaskStatus }>> {
  const rule = TASK_TRANSITIONS[input.action];
  if (!rule) return fail("INVALID_TRANSITION");
  const task = await db.task.findFirst({
    where: { id: taskId, companyId: actor.companyId },
    select: {
      id: true, title: true, status: true, isChecklist: true, assigneeEmployeeId: true, assigneeUserId: true, divisionId: true, branchId: true, departmentId: true,
      createdByUserId: true, requiresPhoto: true, lastOutcome: true, dependsOn: { select: { status: true } }, checklist: { select: { done: true } },
    },
  });
  if (!task) return fail("NOT_FOUND");
  const scopes = await loadTaskScopes(actor);
  const relation = relationTo(scopes, actor, task);
  if (!relation.viewer) return fail("NOT_FOUND");
  const as = rule.by;
  if ((as === "assignee" && !relation.assignee) || (as === "reviewer" && !relation.reviewer)) return fail("FORBIDDEN");
  if (task.isChecklist || !canTransition(input.action, task.status, as)) return fail("INVALID_TRANSITION");

  // A finished or cancelled task no longer holds this one back.
  if ((input.action === "start" || input.action === "submit") && task.dependsOn && !["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.dependsOn.status)) return fail("WAITING_FOR_OTHER");

  const comment = cleanText(input.comment);
  if (comment.length > TASK_LIMITS.comment) return fail("COMMENT_TOO_LONG");
  if ((input.action === "submit" || input.action === "request_changes") && !comment) return fail("COMMENT_REQUIRED");

  let outcome: TaskOutcome | null = null;
  let proof: PreparedFile[] = [];
  if (input.action === "submit") {
    const raw = input.outcome ? String(input.outcome) : "DONE";
    if (raw !== "DONE" && raw !== "NOT_DONE") return fail("INVALID_OUTCOME");
    outcome = raw;
    const prepared = await prepareAll(asFiles(input.files ?? input.file));
    if (!prepared.ok) return fail(prepared.error);
    proof = prepared.files;
    if (outcome === "DONE") {
      if (task.checklist.some((item) => !item.done)) return fail("CHECKLIST_INCOMPLETE");
      if (task.requiresPhoto && !proof.some((file) => file.mimeType.startsWith("image/"))) return fail("PHOTO_REQUIRED");
    }
  }

  const to: TaskStatus = input.action === "approve" ? approvalTarget(task.lastOutcome) : rule.to;
  const changes: Prisma.TaskUpdateManyMutationInput =
    input.action === "submit" ? { submittedAt: now, lastOutcome: outcome }
    : input.action === "approve" ? { reviewedAt: now, reviewedByUserId: actor.userId, completedAt: to === "COMPLETED" ? now : null }
    : input.action === "request_changes" ? { reviewedAt: now, reviewedByUserId: actor.userId }
    : input.action === "cancel" ? { cancelledAt: now }
    : {};

  const updated = await db.$transaction(async (tx) => {
    const moved = await tx.task.updateMany({
      where: { id: task.id, companyId: actor.companyId, status: task.status },
      data: { status: to, ...changes },
    });
    if (moved.count !== 1) return false;
    const event = await tx.taskEvent.create({
      data: { companyId: actor.companyId, taskId: task.id, type: rule.event, actorUserId: actor.userId, fromStatus: task.status, toStatus: to, outcome, comment: comment || null },
      select: { id: true },
    });
    for (const file of proof) {
      const attachment = await storeAttachment(tx, { companyId: actor.companyId, employeeId: task.assigneeEmployeeId, uploadedById: actor.userId, purpose: ATTACHMENT_PURPOSE.TASK_FILE, file });
      await tx.taskFile.create({ data: { companyId: actor.companyId, taskId: task.id, eventId: event.id, attachmentId: attachment.id } });
    }
    return true;
  });
  if (!updated) return fail("CONFLICT");

  if (as === "reviewer") {
    await logTenantEvent({
      companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email,
      action: input.action === "approve" ? (to === "NOT_COMPLETED" ? "TASK_CLOSED_NOT_DONE" : "TASK_APPROVED") : input.action === "cancel" ? "TASK_CANCELLED" : "TASK_CHANGES_REQUESTED",
      entityType: "Task", entityId: task.id, reason: comment || undefined,
      beforeData: { status: task.status }, afterData: { status: to },
    });
  }

  if (input.action === "submit") {
    // The manager who gave the task reviews it; anyone else in scope still
    // sees it under "Awaiting review".
    await notify(actor.companyId, [task.createdByUserId !== task.assigneeUserId ? task.createdByUserId : null], "TASK_SUBMITTED", task, { comment, outcome, forAssignee: false });
  } else if (input.action === "approve") {
    await notify(actor.companyId, [task.assigneeUserId], to === "NOT_COMPLETED" ? "TASK_CLOSED_NOT_DONE" : "TASK_APPROVED", task, { comment, forAssignee: true });
  } else if (input.action === "request_changes") {
    await notify(actor.companyId, [task.assigneeUserId], "TASK_CHANGES_REQUESTED", task, { comment, forAssignee: true });
  } else if (input.action === "cancel") {
    await notify(actor.companyId, [task.assigneeUserId], "TASK_CANCELLED", task, { comment, forAssignee: true });
  }
  return { ok: true, id: task.id, status: to };
}

/** The assignee ticks or unticks a checklist step (recorded in the history). */
export async function setChecklistItem(actor: TaskActor, taskId: string, itemId: string, done: boolean, now: Date = new Date()): Promise<TaskResult> {
  const task = await db.task.findFirst({
    where: { id: taskId, companyId: actor.companyId },
    select: { id: true, status: true, dueAt: true, isChecklist: true, assigneeEmployeeId: true, assigneeUserId: true, divisionId: true, branchId: true, departmentId: true },
  });
  if (!task) return fail("NOT_FOUND");
  const relation = relationTo(await loadTaskScopes(actor), actor, task);
  if (!relation.viewer) return fail("NOT_FOUND");
  if (!relation.assignee) return fail("FORBIDDEN");
  if (task.isChecklist ? !checklistOpen(task, now) : !canEditChecklist(task.status)) return fail("INVALID_TRANSITION");
  const item = await db.taskChecklistItem.findFirst({ where: { id: itemId, taskId: task.id, companyId: actor.companyId }, select: { id: true, label: true, done: true } });
  if (!item) return fail("NOT_FOUND");
  if (item.done === done) return { ok: true, id: task.id };
  if (task.isChecklist) {
    await db.$transaction(async (tx) => {
      // Locks the task first, so two quick ticks cannot each miss the other.
      await tx.task.update({ where: { id: task.id }, data: { status: "IN_PROGRESS", completedAt: null } });
      await tx.taskChecklistItem.update({ where: { id: item.id }, data: done ? { done: true, doneAt: now, doneByUserId: actor.userId } : { done: false, doneAt: null, doneByUserId: null } });
      if ((await tx.taskChecklistItem.count({ where: { taskId: task.id, done: false } })) === 0) await tx.task.update({ where: { id: task.id }, data: { status: "COMPLETED", completedAt: now } });
    });
    return { ok: true, id: task.id };
  }
  await db.$transaction([
    db.taskChecklistItem.update({ where: { id: item.id }, data: done ? { done: true, doneAt: now, doneByUserId: actor.userId } : { done: false, doneAt: null, doneByUserId: null } }),
    db.taskEvent.create({ data: { companyId: actor.companyId, taskId: task.id, type: "CHECKLIST", actorUserId: actor.userId, comment: `${done ? "✓" : "✗"} ${item.label}` } }),
  ]);
  return { ok: true, id: task.id };
}

/** A comment from the assignee or a manager of the task. */
export async function commentOnTask(actor: TaskActor, taskId: string, rawComment: unknown): Promise<TaskResult> {
  const comment = cleanText(rawComment);
  if (!comment) return fail("COMMENT_REQUIRED");
  if (comment.length > TASK_LIMITS.comment) return fail("COMMENT_TOO_LONG");
  const task = await db.task.findFirst({
    where: { id: taskId, companyId: actor.companyId },
    select: { id: true, title: true, createdByUserId: true, assigneeEmployeeId: true, assigneeUserId: true, divisionId: true, branchId: true, departmentId: true },
  });
  if (!task) return fail("NOT_FOUND");
  const relation = relationTo(await loadTaskScopes(actor), actor, task);
  if (!relation.viewer) return fail("NOT_FOUND");
  if (!relation.assignee && !relation.reviewer) return fail("FORBIDDEN");
  await db.taskEvent.create({ data: { companyId: actor.companyId, taskId: task.id, type: "COMMENTED", actorUserId: actor.userId, comment } });
  // The other side of the task hears about it.
  if (relation.assignee) await notify(actor.companyId, [task.createdByUserId !== actor.userId ? task.createdByUserId : null], "TASK_COMMENTED", task, { comment, forAssignee: false });
  else await notify(actor.companyId, [task.assigneeUserId], "TASK_COMMENTED", task, { comment, forAssignee: true });
  return { ok: true, id: task.id };
}

/**
 * A manager in scope corrects an open task: wording, priority, due time,
 * project, or gives it to someone else (who then starts it from the
 * beginning). What changed is kept in the history.
 */
export async function editTask(actor: TaskActor, taskId: string, input: { title?: unknown; description?: unknown; priority?: unknown; dueAt?: unknown; projectId?: unknown; assigneeEmployeeId?: unknown }): Promise<TaskResult> {
  const task = await db.task.findFirst({ where: { id: taskId, companyId: actor.companyId } });
  if (!task) return fail("NOT_FOUND");
  const scopes = await loadTaskScopes(actor);
  const relation = relationTo(scopes, actor, task);
  if (!relation.viewer) return fail("NOT_FOUND");
  if (!relation.reviewer) return fail("FORBIDDEN");
  if (task.isChecklist) return fail("INVALID_TRANSITION");
  if (!(OPEN_TASK_STATUSES as readonly string[]).includes(task.status)) return fail("TASK_CLOSED");
  const title = cleanText(input.title);
  const description = cleanText(input.description);
  if (!title) return fail("TITLE_REQUIRED");
  if (title.length > TASK_LIMITS.title) return fail("TITLE_TOO_LONG");
  if (description.length > TASK_LIMITS.description) return fail("DESCRIPTION_TOO_LONG");
  const priority = String(input.priority ?? task.priority) as TaskPriority;
  if (!(TASK_PRIORITIES as readonly string[]).includes(priority)) return fail("INVALID_PRIORITY");
  const dueAt = parseDue(input.dueAt);
  if (dueAt === "invalid") return fail("INVALID_DUE");
  const projectId = cleanText(input.projectId) || null;
  if (projectId && projectId !== task.projectId && !(await db.taskProject.findFirst({ where: { id: projectId, companyId: actor.companyId, closedAt: null }, select: { id: true } }))) return fail("PROJECT_NOT_FOUND");
  const nextId = cleanText(input.assigneeEmployeeId) || task.assigneeEmployeeId;
  const moved = nextId !== task.assigneeEmployeeId
    ? await db.employee.findFirst({ where: { id: nextId, companyId: actor.companyId, deletedAt: null, status: "ACTIVE" }, select: { id: true, userId: true, divisionId: true, branchId: true, departmentId: true, fullName: true, arabicName: true } })
    : null;
  if (nextId !== task.assigneeEmployeeId) {
    if (!moved) return fail("EMPLOYEE_NOT_FOUND");
    if (!scopeCovers(scopes.manage, moved)) return fail("OUT_OF_SCOPE");
    if (!moved.userId) return fail("EMPLOYEE_NO_LOGIN");
  }
  const dueChanged = (task.dueAt?.getTime() ?? 0) !== (dueAt?.getTime() ?? 0);
  const changed = [title !== task.title && "title", description !== (task.description ?? "") && "description", priority !== task.priority && "priority", dueChanged && "due", projectId !== task.projectId && "project", moved && "assignee"].filter(Boolean) as string[];
  if (changed.length === 0) return { ok: true, id: task.id };
  const saved = await db.$transaction(async (tx) => {
    const updated = await tx.task.updateMany({
      where: { id: task.id, companyId: actor.companyId, status: task.status, updatedAt: task.updatedAt },
      data: {
        title, description: description || null, priority, dueAt, projectId,
        ...(dueChanged ? { reminderSentAt: null } : {}),
        ...(moved ? { assigneeEmployeeId: moved.id, assigneeUserId: moved.userId, divisionId: moved.divisionId, branchId: moved.branchId, departmentId: moved.departmentId, status: "ASSIGNED" as const, submittedAt: null, lastOutcome: null } : {}),
      },
    });
    if (updated.count !== 1) return false;
    if (moved) await tx.taskChecklistItem.updateMany({ where: { taskId: task.id }, data: { done: false, doneAt: null, doneByUserId: null } });
    await tx.taskEvent.create({ data: { companyId: actor.companyId, taskId: task.id, type: "EDITED", actorUserId: actor.userId, fromStatus: task.status, toStatus: moved ? "ASSIGNED" : task.status, comment: moved ? `→ ${moved.arabicName || moved.fullName}` : null } });
    return true;
  });
  if (!saved) return fail("CONFLICT");
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "TASK_EDITED", entityType: "Task", entityId: task.id, beforeData: { title: task.title, priority: task.priority, dueAt: task.dueAt, assigneeEmployeeId: task.assigneeEmployeeId }, afterData: { changed, title, priority, dueAt, assigneeEmployeeId: nextId } });
  if (moved) {
    await notify(actor.companyId, [moved.userId], "TASK_ASSIGNED", { id: task.id, title }, { forAssignee: true });
    await notify(actor.companyId, [task.assigneeUserId], "TASK_CANCELLED", { id: task.id, title }, { forAssignee: true });
  } else await notify(actor.companyId, [task.assigneeUserId], "TASK_EDITED", { id: task.id, title }, { forAssignee: true });
  return { ok: true, id: task.id };
}

// ─── Reminders ───────────────────────────────────────────────────────────

/**
 * Sends one "due soon" reminder per task, to the assignee, when an open task
 * is due within the next 24 hours. Safe to run any number of times: each task
 * is claimed with reminderSentAt before notifying.
 */
export async function sendDueTaskReminders(params: { companyId?: string; now?: Date } = {}) {
  const now = params.now ?? new Date();
  const candidates = await db.task.findMany({
    where: {
      ...(params.companyId ? { companyId: params.companyId } : {}),
      status: { in: [...WORKING_TASK_STATUSES] },
      isChecklist: false,
      reminderSentAt: null,
      dueAt: { gt: now, lte: new Date(now.getTime() + TASK_REMINDER_LEAD_MS) },
    },
    select: { id: true, companyId: true, title: true, assigneeUserId: true },
    take: 500,
  });
  let sent = 0;
  for (const task of candidates) {
    const claimed = await db.task.updateMany({ where: { id: task.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (claimed.count !== 1) continue;
    await db.taskEvent.create({ data: { companyId: task.companyId, taskId: task.id, type: "REMINDED" } });
    await notify(task.companyId, [task.assigneeUserId], "TASK_DUE_SOON", task, { forAssignee: true });
    sent++;
  }
  return { sent };
}

/** People a manager may assign to (active, with a login, in their manage scope). */
export async function assignableEmployees(actor: TaskActor) {
  const scopes = await loadTaskScopes(actor);
  const where = teamEmployeeWhere(scopes.manage);
  if (!where || !hasTeamScope(scopes.manage)) return [];
  return db.employee.findMany({
    where: { companyId: actor.companyId, deletedAt: null, status: "ACTIVE", userId: { not: null }, ...where },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, branch: { select: { name: true } }, department: { select: { name: true } }, division: { select: { id: true, name: true } } },
    orderBy: { fullName: "asc" },
    take: 5000,
  });
}

export { loadTaskScopes };
