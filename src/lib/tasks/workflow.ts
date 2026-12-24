/**
 * Task workflow, as data. The assignee moves a task forward; a manager in
 * scope reviews it. Completed and cancelled tasks are final.
 *
 *   ASSIGNED ──start──▶ IN_PROGRESS ──submit──▶ SUBMITTED ──approve──▶ COMPLETED
 *                                                     (reported "not done" ──approve──▶ NOT_COMPLETED)
 *                            ▲                      │
 *                            └──start── CHANGES_REQUESTED ◀──request changes
 *   (CHANGES_REQUESTED can also be submitted again directly.)
 *   Any open task ──cancel (manager)──▶ CANCELLED
 *
 * Nothing here touches attendance, payroll or deductions.
 */
import type { TaskEventType, TaskPriority, TaskStatus } from "@prisma/client";

export const TASK_STATUSES = ["ASSIGNED", "IN_PROGRESS", "SUBMITTED", "CHANGES_REQUESTED", "COMPLETED", "NOT_COMPLETED", "CANCELLED"] as const satisfies readonly TaskStatus[];
export const CLOSED_TASK_STATUSES = ["COMPLETED", "NOT_COMPLETED", "CANCELLED"] as const satisfies readonly TaskStatus[];
export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const satisfies readonly TaskPriority[];
export const OPEN_TASK_STATUSES = ["ASSIGNED", "IN_PROGRESS", "SUBMITTED", "CHANGES_REQUESTED"] as const satisfies readonly TaskStatus[];
/** Statuses where the assignee still owes work (used for overdue and reminders). */
export const WORKING_TASK_STATUSES = ["ASSIGNED", "IN_PROGRESS", "CHANGES_REQUESTED"] as const satisfies readonly TaskStatus[];

export type TaskAction = "start" | "submit" | "approve" | "request_changes" | "cancel";
export type TaskActorRole = "assignee" | "reviewer";

type Transition = { from: readonly TaskStatus[]; to: TaskStatus; by: TaskActorRole; event: TaskEventType };

export const TASK_TRANSITIONS: Record<TaskAction, Transition> = {
  start: { from: ["ASSIGNED", "CHANGES_REQUESTED"], to: "IN_PROGRESS", by: "assignee", event: "STARTED" },
  submit: { from: ["IN_PROGRESS", "CHANGES_REQUESTED"], to: "SUBMITTED", by: "assignee", event: "SUBMITTED" },
  approve: { from: ["SUBMITTED"], to: "COMPLETED", by: "reviewer", event: "APPROVED" },
  request_changes: { from: ["SUBMITTED"], to: "CHANGES_REQUESTED", by: "reviewer", event: "CHANGES_REQUESTED" },
  cancel: { from: ["ASSIGNED", "IN_PROGRESS", "SUBMITTED", "CHANGES_REQUESTED"], to: "CANCELLED", by: "reviewer", event: "CANCELLED" },
};

/**
 * Where an approval lands: a report of "done" closes the task as completed;
 * a report of "not done" is closed as not completed (the reason stays on record).
 */
export function approvalTarget(lastOutcome: "DONE" | "NOT_DONE" | null | undefined): TaskStatus {
  return lastOutcome === "NOT_DONE" ? "NOT_COMPLETED" : "COMPLETED";
}

/** The assignee may tick checklist steps while the work is theirs. */
export function canEditChecklist(status: TaskStatus) {
  return (WORKING_TASK_STATUSES as readonly string[]).includes(status);
}

/** A work checklist stays open this long after its end time, for shifts that run late. */
export const CHECKLIST_GRACE_MS = 6 * 60 * 60 * 1000;

/** Ticks (and corrections) are taken until the checklist's day is over, also once all is ticked. */
export function checklistOpen(task: { status: TaskStatus; dueAt: Date | null }, now: Date = new Date()) {
  return ["ASSIGNED", "IN_PROGRESS", "COMPLETED"].includes(task.status) && Boolean(task.dueAt && now.getTime() < task.dueAt.getTime() + CHECKLIST_GRACE_MS);
}

export function canTransition(action: TaskAction, from: TaskStatus, as: TaskActorRole): boolean {
  const rule = TASK_TRANSITIONS[action];
  return rule.by === as && rule.from.includes(from);
}

/** Actions the given person may take on a task in its current status. */
export function availableActions(status: TaskStatus, roles: { assignee: boolean; reviewer: boolean }): TaskAction[] {
  return (Object.keys(TASK_TRANSITIONS) as TaskAction[]).filter((action) =>
    (roles.assignee && canTransition(action, status, "assignee")) || (roles.reviewer && canTransition(action, status, "reviewer")),
  );
}

export function isOverdue(task: { status: TaskStatus; dueAt: Date | null }, now: Date = new Date()): boolean {
  return Boolean(task.dueAt && task.dueAt.getTime() < now.getTime() && (WORKING_TASK_STATUSES as readonly string[]).includes(task.status));
}

export const TASK_LIMITS = { title: 160, description: 4000, comment: 2000, checklistItems: 30, checklistLabel: 200, filesPerReport: 5, assigneesPerBatch: 100 } as const;
/** Reminder goes out once, this long before the due time. */
export const TASK_REMINDER_LEAD_MS = 24 * 60 * 60 * 1000;
