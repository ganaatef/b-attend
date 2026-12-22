/**
 * Tasks: a manager gives one employee a piece of work; the employee starts it,
 * submits a completion note (and optionally a file); a manager in scope
 * approves it or asks for changes. Every step is written to TaskEvent and the
 * manager-side decisions to the audit log. Notifications reuse notifyUsers
 * (in-app + push). Nothing here reads or writes attendance or payroll.
 */
import type { Prisma, TaskPriority, TaskStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { notifyUsers } from "@/lib/notifications/push";
import { ATTACHMENT_PURPOSE, prepareUpload, storeAttachment, type UploadError } from "@/lib/files/attachments";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { addDaysYmd, tenantDayBounds, tenantToday } from "@/lib/time/tenant-time";
import {
  OPEN_TASK_STATUSES,
  TASK_LIMITS,
  TASK_PRIORITIES,
  TASK_REMINDER_LEAD_MS,
  TASK_STATUSES,
  TASK_TRANSITIONS,
  WORKING_TASK_STATUSES,
  availableActions,
  canTransition,
  isOverdue,
  type TaskAction,
} from "./workflow";
import { hasTeamScope, loadTaskScopes, mergeScopes, relationTo, scopeCovers, teamTaskWhere, type TaskActor, type TaskScopes } from "./access";

export type TaskError =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "OUT_OF_SCOPE"
  | "EMPLOYEE_NOT_FOUND"
  | "EMPLOYEE_NO_LOGIN"
  | "TITLE_REQUIRED"
  | "TITLE_TOO_LONG"
  | "DESCRIPTION_TOO_LONG"
  | "COMMENT_REQUIRED"
  | "COMMENT_TOO_LONG"
  | "INVALID_PRIORITY"
  | "INVALID_DUE"
  | "DUE_IN_PAST"
  | "INVALID_TRANSITION"
  | "CONFLICT"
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
} as const;

// ─── Notifications ───────────────────────────────────────────────────────

export const TASK_NOTIFICATION_EVENTS = [
  "TASK_ASSIGNED",
  "TASK_DUE_SOON",
  "TASK_SUBMITTED",
  "TASK_CHANGES_REQUESTED",
  "TASK_APPROVED",
  "TASK_CANCELLED",
] as const;
export type TaskNotificationEvent = (typeof TASK_NOTIFICATION_EVENTS)[number];

/** Link a notification opens: the assignee's view or the manager's. */
export function taskLink(taskId: string, forAssignee: boolean) {
  return forAssignee ? `/my-tasks/${taskId}` : `/tasks/${taskId}`;
}

async function notify(companyId: string, userIds: Array<string | null | undefined>, event: TaskNotificationEvent, task: { id: string; title: string }, extra: { comment?: string | null; forAssignee: boolean }) {
  const recipients = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (recipients.length === 0) return;
  await notifyUsers(
    recipients.map((userId) => ({
      companyId,
      userId,
      eventType: event,
      title: task.title,
      body: JSON.stringify({ taskId: task.id, ...(extra.comment ? { comment: extra.comment.slice(0, 280) } : {}) }),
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

// ─── Create ──────────────────────────────────────────────────────────────

export interface CreateTaskInput {
  title: unknown;
  description?: unknown;
  priority?: unknown;
  /** ISO instant (the form converts the manager's local time with the company zone). */
  dueAt?: unknown;
  assigneeEmployeeId: unknown;
  file?: unknown;
}

export async function createTask(actor: TaskActor, input: CreateTaskInput, now: Date = new Date()): Promise<TaskResult> {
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
  if (dueAt && dueAt.getTime() < now.getTime() - 5 * 60_000) return fail("DUE_IN_PAST");

  const employee = await db.employee.findFirst({
    where: { id: String(input.assigneeEmployeeId ?? ""), companyId: actor.companyId, deletedAt: null, status: "ACTIVE" },
    select: { id: true, userId: true, branchId: true, departmentId: true },
  });
  if (!employee) return fail("EMPLOYEE_NOT_FOUND");

  const scopes = await loadTaskScopes(actor);
  if (!scopeCovers(scopes.manage, employee)) return fail("OUT_OF_SCOPE");
  // The employee must be able to sign in to see and answer the task.
  if (!employee.userId) return fail("EMPLOYEE_NO_LOGIN");

  let upload: Awaited<ReturnType<typeof prepareUpload>> | null = null;
  if (input.file && (input.file as Blob).size > 0) {
    upload = await prepareUpload(input.file);
    if (!upload.ok) return fail(upload.code);
  }

  const task = await db.$transaction(async (tx) => {
    const attachmentId = upload?.ok
      ? (await storeAttachment(tx, { companyId: actor.companyId, employeeId: employee.id, uploadedById: actor.userId, purpose: ATTACHMENT_PURPOSE.TASK_FILE, file: upload.file })).id
      : null;
    const created = await tx.task.create({
      data: {
        companyId: actor.companyId,
        title,
        description: description || null,
        priority,
        dueAt,
        assigneeEmployeeId: employee.id,
        assigneeUserId: employee.userId,
        branchId: employee.branchId,
        departmentId: employee.departmentId,
        createdByUserId: actor.userId,
        attachmentId,
      },
      select: { id: true, title: true },
    });
    await tx.taskEvent.create({ data: { companyId: actor.companyId, taskId: created.id, type: "CREATED", actorUserId: actor.userId, toStatus: "ASSIGNED" } });
    return created;
  });

  await logTenantEvent({
    companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email,
    action: "TASK_CREATED", entityType: "Task", entityId: task.id,
    afterData: { assigneeEmployeeId: employee.id, priority, dueAt: dueAt?.toISOString() ?? null },
  });
  await notify(actor.companyId, [employee.userId], "TASK_ASSIGNED", task, { forAssignee: true });
  return { ok: true, id: task.id };
}

// ─── Read ────────────────────────────────────────────────────────────────

export interface TaskFilters {
  employeeId?: string;
  departmentId?: string;
  branchId?: string;
  status?: string;
  priority?: string;
  /** overdue | today | week | none */
  due?: string;
  /** Show completed and cancelled tasks too (default: open only, unless a status is chosen). */
  includeClosed?: boolean;
}

/** The tasks a manager may see, filtered. Null when the actor has no team scope. */
export async function listTeamTasks(actor: TaskActor, filters: TaskFilters = {}, now: Date = new Date()) {
  const scopes = await loadTaskScopes(actor);
  const scope = mergeScopes(scopes.view, scopes.manage);
  const base = teamTaskWhere(scope);
  if (!base) return null;
  const timeZone = await getCompanyTimeZone(actor.companyId);
  const and: Prisma.TaskWhereInput[] = [{ companyId: actor.companyId }, base];
  if (filters.employeeId) and.push({ assigneeEmployeeId: filters.employeeId });
  if (filters.departmentId) and.push({ departmentId: filters.departmentId });
  if (filters.branchId) and.push({ branchId: filters.branchId });
  if (filters.priority && (TASK_PRIORITIES as readonly string[]).includes(filters.priority)) and.push({ priority: filters.priority as TaskPriority });
  if (filters.status && (TASK_STATUSES as readonly string[]).includes(filters.status)) and.push({ status: filters.status as TaskStatus });
  else if (!filters.includeClosed) and.push({ status: { in: [...OPEN_TASK_STATUSES] } });
  const dueWhere = dueFilter(filters.due, now, timeZone);
  if (dueWhere) and.push(dueWhere);

  const [tasks, summary] = await Promise.all([
    db.task.findMany({
      where: { AND: and },
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 300,
      select: { id: true, title: true, priority: true, status: true, dueAt: true, createdAt: true, submittedAt: true, branchId: true, departmentId: true, assigneeUserId: true, assignee: { select: ASSIGNEE_SELECT } },
    }),
    teamSummary(actor.companyId, base, now),
  ]);
  return {
    tasks: tasks.map((task) => ({ ...task, overdue: isOverdue(task, now) })),
    summary,
    canManage: hasTeamScope(scopes.manage),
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
  const where = { AND: [{ companyId }, base] };
  const [byStatus, overdue] = await Promise.all([
    db.task.groupBy({ by: ["status"], where, _count: { _all: true } }),
    db.task.count({ where: { AND: [{ companyId }, base, { dueAt: { lt: now }, status: { in: [...WORKING_TASK_STATUSES] } }] } }),
  ]);
  const count = (status: TaskStatus) => byStatus.find((row) => row.status === status)?._count._all ?? 0;
  return {
    open: count("ASSIGNED") + count("IN_PROGRESS") + count("CHANGES_REQUESTED"),
    inProgress: count("IN_PROGRESS"),
    awaitingReview: count("SUBMITTED"),
    changesRequested: count("CHANGES_REQUESTED"),
    completed: count("COMPLETED"),
    overdue,
  };
}

/** The signed-in employee's own tasks (open first, then the last 30 closed). */
export async function listMyTasks(actor: TaskActor, now: Date = new Date()) {
  const where = { companyId: actor.companyId, assigneeUserId: actor.userId };
  const select = { id: true, title: true, priority: true, status: true, dueAt: true, createdAt: true, updatedAt: true } as const;
  const [open, closed] = await Promise.all([
    db.task.findMany({ where: { ...where, status: { in: [...OPEN_TASK_STATUSES] } }, orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 200, select }),
    db.task.findMany({ where: { ...where, status: { in: ["COMPLETED", "CANCELLED"] } }, orderBy: { updatedAt: "desc" }, take: 30, select }),
  ]);
  const mark = <T extends { status: TaskStatus; dueAt: Date | null }>(rows: T[]) => rows.map((task) => ({ ...task, overdue: isOverdue(task, now) }));
  return { open: mark(open), closed: mark(closed) };
}

/** One task with its history, or null if the actor may not see it. */
export async function getTask(actor: TaskActor, taskId: string, now: Date = new Date()) {
  const task = await db.task.findFirst({
    where: { id: taskId, companyId: actor.companyId },
    include: {
      assignee: { select: ASSIGNEE_SELECT },
      attachment: { select: { id: true, fileName: true, mimeType: true } },
      events: { orderBy: { createdAt: "asc" }, include: { attachment: { select: { id: true, fileName: true, mimeType: true } } } },
    },
  });
  if (!task) return null;
  const scopes = await loadTaskScopes(actor);
  const relation = relationTo(scopes, actor, task);
  if (!relation.viewer) return null;
  const userIds = [...new Set([task.createdByUserId, task.reviewedByUserId, ...task.events.map((event) => event.actorUserId)].filter((id): id is string => Boolean(id)))];
  const users = await db.user.findMany({ where: { id: { in: userIds }, companyId: actor.companyId }, select: { id: true, name: true } });
  const names = new Map(users.map((user) => [user.id, user.name]));
  return {
    task: { ...task, overdue: isOverdue(task, now) },
    relation,
    actions: availableActions(task.status, relation),
    names: Object.fromEntries(names),
  };
}

// ─── Change ──────────────────────────────────────────────────────────────

export interface TransitionInput {
  action: TaskAction;
  comment?: unknown;
  file?: unknown;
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
    select: { id: true, title: true, status: true, assigneeEmployeeId: true, assigneeUserId: true, branchId: true, departmentId: true, createdByUserId: true },
  });
  if (!task) return fail("NOT_FOUND");
  const scopes = await loadTaskScopes(actor);
  const relation = relationTo(scopes, actor, task);
  if (!relation.viewer) return fail("NOT_FOUND");
  const as = rule.by;
  if ((as === "assignee" && !relation.assignee) || (as === "reviewer" && !relation.reviewer)) return fail("FORBIDDEN");
  if (!canTransition(input.action, task.status, as)) return fail("INVALID_TRANSITION");

  const comment = cleanText(input.comment);
  if (comment.length > TASK_LIMITS.comment) return fail("COMMENT_TOO_LONG");
  if ((input.action === "submit" || input.action === "request_changes") && !comment) return fail("COMMENT_REQUIRED");

  let upload: Awaited<ReturnType<typeof prepareUpload>> | null = null;
  if (input.action === "submit" && input.file && (input.file as Blob).size > 0) {
    upload = await prepareUpload(input.file);
    if (!upload.ok) return fail(upload.code);
  }

  const timestamps: Prisma.TaskUpdateManyMutationInput =
    input.action === "submit" ? { submittedAt: now }
    : input.action === "approve" ? { reviewedAt: now, reviewedByUserId: actor.userId, completedAt: now }
    : input.action === "request_changes" ? { reviewedAt: now, reviewedByUserId: actor.userId }
    : input.action === "cancel" ? { cancelledAt: now }
    : {};

  const updated = await db.$transaction(async (tx) => {
    const moved = await tx.task.updateMany({
      where: { id: task.id, companyId: actor.companyId, status: task.status },
      data: { status: rule.to, ...timestamps },
    });
    if (moved.count !== 1) return false;
    const attachmentId = upload?.ok
      ? (await storeAttachment(tx, { companyId: actor.companyId, employeeId: task.assigneeEmployeeId, uploadedById: actor.userId, purpose: ATTACHMENT_PURPOSE.TASK_FILE, file: upload.file })).id
      : null;
    await tx.taskEvent.create({
      data: { companyId: actor.companyId, taskId: task.id, type: rule.event, actorUserId: actor.userId, fromStatus: task.status, toStatus: rule.to, comment: comment || null, attachmentId },
    });
    return true;
  });
  if (!updated) return fail("CONFLICT");

  if (as === "reviewer") {
    await logTenantEvent({
      companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email,
      action: input.action === "approve" ? "TASK_APPROVED" : input.action === "cancel" ? "TASK_CANCELLED" : "TASK_CHANGES_REQUESTED",
      entityType: "Task", entityId: task.id, reason: comment || undefined,
      beforeData: { status: task.status }, afterData: { status: rule.to },
    });
  }

  if (input.action === "submit") {
    // The manager who gave the task reviews it; if they no longer manage this
    // scope, anyone else in scope still sees it under "Awaiting review".
    await notify(actor.companyId, [task.createdByUserId !== task.assigneeUserId ? task.createdByUserId : null], "TASK_SUBMITTED", task, { comment, forAssignee: false });
  } else if (input.action === "approve") {
    await notify(actor.companyId, [task.assigneeUserId], "TASK_APPROVED", task, { comment, forAssignee: true });
  } else if (input.action === "request_changes") {
    await notify(actor.companyId, [task.assigneeUserId], "TASK_CHANGES_REQUESTED", task, { comment, forAssignee: true });
  } else if (input.action === "cancel") {
    await notify(actor.companyId, [task.assigneeUserId], "TASK_CANCELLED", task, { comment, forAssignee: true });
  }
  return { ok: true, id: task.id, status: rule.to };
}

/** A comment from the assignee or anyone who manages or views the task. */
export async function commentOnTask(actor: TaskActor, taskId: string, rawComment: unknown): Promise<TaskResult> {
  const comment = cleanText(rawComment);
  if (!comment) return fail("COMMENT_REQUIRED");
  if (comment.length > TASK_LIMITS.comment) return fail("COMMENT_TOO_LONG");
  const task = await db.task.findFirst({
    where: { id: taskId, companyId: actor.companyId },
    select: { id: true, title: true, status: true, assigneeUserId: true, branchId: true, departmentId: true, createdByUserId: true },
  });
  if (!task) return fail("NOT_FOUND");
  const scopes: TaskScopes = await loadTaskScopes(actor);
  const relation = relationTo(scopes, actor, task);
  if (!relation.viewer) return fail("NOT_FOUND");
  if (!relation.assignee && !relation.reviewer) return fail("FORBIDDEN");
  await db.taskEvent.create({ data: { companyId: actor.companyId, taskId: task.id, type: "COMMENTED", actorUserId: actor.userId, comment } });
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
  const scope = scopes.manage;
  if (!hasTeamScope(scope)) return [];
  const or: Prisma.EmployeeWhereInput[] = scope.tenant ? [] : [
    ...(scope.branchIds.length ? [{ branchId: { in: scope.branchIds } }] : []),
    ...(scope.departmentIds.length ? [{ departmentId: { in: scope.departmentIds } }] : []),
  ];
  return db.employee.findMany({
    where: { companyId: actor.companyId, deletedAt: null, status: "ACTIVE", userId: { not: null }, ...(or.length ? { OR: or } : {}) },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, branch: { select: { name: true } }, department: { select: { name: true } } },
    orderBy: { fullName: "asc" },
    take: 1000,
  });
}

export { loadTaskScopes };
