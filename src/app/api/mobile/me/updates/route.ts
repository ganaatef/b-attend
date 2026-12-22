import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ANNOUNCEMENT_EVENTS } from "@/lib/notifications/announcements";
import { TASK_NOTIFICATION_EVENTS } from "@/lib/tasks/service";
import { requireMobileEmployee } from "@/lib/auth/mobile";

const WINDOW_DAYS = 30;
const MANAGER_EVENTS = ["LEAVE_REQUESTED", "MISSION_REQUESTED", "ADVANCE_REQUESTED", "OVERTIME_REQUESTED", "SHIFT_SWAP_TO_APPROVE", "OVERTIME_AWAITING_HR", "CLOCK_OUT_REQUESTED", "DEVICE_REQUESTED", "DEVICE_MISUSE", "PENALTY_REQUESTED", "INVESTIGATION_REFERRED", "INVESTIGATION_ANSWERED"];
const CASE_EVENTS = ["INVESTIGATION_OPENED", "INVESTIGATION_QUESTION", "INVESTIGATION_CLOSED", "EMPLOYEE_SUSPENDED", "PENALTY_STATEMENT_ASKED", "DEVICE_APPROVED", "DEVICE_REJECTED"] as const;

type Update = {
  id: string;
  kind: "LEAVE" | "MISSION" | "ADVANCE" | "WARNING" | "TRAINING" | "ASSET" | "OVERTIME" | "ANNOUNCEMENT" | "TASK" | "CASE" | "MANAGER";
  /** Tasks: the task to open. */
  taskId?: string;
  /** Tasks: the reader manages it (opens the team task, not "my task"). */
  team?: boolean;
  status: string;
  at: Date;
  title: string | null;
  body?: string;
  /** Leave and mission start, or the advance amount. */
  date?: Date | null;
  amount?: number | null;
  minutes?: number | null;
};

/**
 * What happened to the employee in the last 30 days, newest first: decisions
 * on their leave, mission and advance requests, new warnings, training and
 * items handed over. Announcement rows come from the employee’s own inbox.
 */
export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const companyId = context.employee.companyId;
  const employeeId = context.employee.id;
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 3600_000);

  const [leaves, missions, advances, warnings, training, assets, overtime, announcements, taskNotes, managerNotes, caseNotes] = await Promise.all([
    db.leaveRequest.findMany({
      where: { companyId, employeeId, OR: [{ approvedAt: { gte: since } }, { rejectedAt: { gte: since } }] },
      select: { id: true, status: true, approvedAt: true, rejectedAt: true, startDate: true, leaveType: { select: { name: true } } },
      take: 30,
    }),
    db.missionRequest.findMany({
      where: { companyId, employeeId, decidedAt: { gte: since } },
      select: { id: true, status: true, decidedAt: true, date: true, reason: true },
      take: 30,
    }),
    db.salaryAdvance.findMany({
      where: { companyId, employeeId, decidedAt: { gte: since } },
      select: { id: true, status: true, decidedAt: true, amount: true },
      take: 30,
    }),
    db.employeeWarning.findMany({
      where: { companyId, employeeId, createdAt: { gte: since }, status: { not: "CANCELLED" } },
      select: { id: true, status: true, createdAt: true, reason: true, acknowledgedByEmployee: true },
      take: 30,
    }),
    db.trainingAssignment.findMany({
      where: { companyId, employeeId, assignedAt: { gte: since }, status: { not: "CANCELLED" } },
      select: { id: true, status: true, assignedAt: true, dueDate: true, course: { select: { title: true } } },
      take: 30,
    }),
    db.assetAssignment.findMany({
      where: { companyId, employeeId, assignedAt: { gte: since } },
      select: { id: true, status: true, assignedAt: true, asset: { select: { name: true } } },
      take: 30,
    }),
    db.approvalRequest.findMany({
      where: { companyId, employeeId, type: "OVERTIME", OR: [{ approvedAt: { gte: since } }, { rejectedAt: { gte: since } }] },
      select: { id: true, status: true, approvedAt: true, rejectedAt: true, date: true, approvedMinutes: true, proposedMinutes: true, managerNotes: true },
      take: 30,
    }),
    db.notification.findMany({
      where: { companyId, userId: context.user.id, eventType: { in: [...ANNOUNCEMENT_EVENTS] }, channel: "IN_APP", createdAt: { gte: since } },
      select: { id: true, title: true, body: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 50,
    }),
    db.notification.findMany({
      where: { companyId, userId: context.user.id, eventType: { in: [...TASK_NOTIFICATION_EVENTS] }, channel: "IN_APP", createdAt: { gte: since } },
      select: { id: true, title: true, body: true, eventType: true, link: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 50,
    }),
    db.notification.findMany({
      where: { companyId, userId: context.user.id, eventType: { in: MANAGER_EVENTS }, channel: "IN_APP", createdAt: { gte: since } },
      select: { id: true, title: true, eventType: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 50,
    }),
    // Investigations, penalties and phone decisions about the employee.
    db.notification.findMany({
      where: { companyId, userId: context.user.id, eventType: { in: [...CASE_EVENTS] }, channel: "IN_APP", createdAt: { gte: since } },
      select: { id: true, title: true, eventType: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 30,
    }),
  ]);
  const taskIdOf = (body: string) => {
    try {
      const value = JSON.parse(body) as { taskId?: unknown; comment?: unknown };
      return { taskId: typeof value.taskId === "string" ? value.taskId : undefined, comment: typeof value.comment === "string" ? value.comment : undefined };
    } catch {
      return {};
    }
  };

  const updates: Update[] = [
    // status = the event (TASK_ASSIGNED, TASK_APPROVED…), body = the reviewer's comment.
    ...taskNotes.map((item) => ({ id: "task:" + item.id, kind: "TASK" as const, status: item.eventType ?? "TASK", at: item.createdAt, title: item.title, team: Boolean(item.link?.startsWith("/tasks/")), ...(() => { const parsed = taskIdOf(item.body); return { taskId: parsed.taskId, body: parsed.comment }; })() })),
    // Requests and alerts for whoever manages people; the title is the employee.
    ...managerNotes.map((item) => ({ id: "manager:" + item.id, kind: "MANAGER" as const, status: item.eventType ?? "", at: item.createdAt, title: /^[A-Z_]+$/.test(item.title) ? null : item.title })),
    ...caseNotes.map((item) => ({ id: "case:" + item.id, kind: "CASE" as const, status: item.eventType ?? "CASE", at: item.createdAt, title: item.eventType?.startsWith("DEVICE_") ? null : item.title })),
    ...announcements.map((item) => ({ id: "announcement:" + item.id, kind: "ANNOUNCEMENT" as const, status: "PUBLISHED", at: item.createdAt, title: item.title, body: item.body })),
    ...leaves.map((l) => ({
      id: `leave:${l.id}`,
      kind: "LEAVE" as const,
      status: l.status,
      at: (l.approvedAt ?? l.rejectedAt)!,
      title: l.leaveType?.name ?? null,
      date: l.startDate,
    })),
    ...missions.map((m) => ({ id: `mission:${m.id}`, kind: "MISSION" as const, status: m.status, at: m.decidedAt!, title: m.reason, date: m.date })),
    ...advances.map((a) => ({ id: `advance:${a.id}`, kind: "ADVANCE" as const, status: a.status, at: a.decidedAt!, title: null, amount: a.amount })),
    ...warnings.map((w) => ({
      id: `warning:${w.id}`,
      kind: "WARNING" as const,
      status: w.acknowledgedByEmployee ? "ACKNOWLEDGED" : w.status,
      at: w.createdAt,
      title: w.reason,
    })),
    ...training.map((t) => ({ id: `training:${t.id}`, kind: "TRAINING" as const, status: t.status, at: t.assignedAt, title: t.course.title, date: t.dueDate })),
    ...assets.map((a) => ({ id: `asset:${a.id}`, kind: "ASSET" as const, status: a.status, at: a.assignedAt, title: a.asset.name })),
    ...overtime.map((o) => ({
      id: `overtime:${o.id}`,
      kind: "OVERTIME" as const,
      status: o.status,
      at: (o.approvedAt ?? o.rejectedAt)!,
      // Rejected: the manager's reason. Approved: no title, minutes in `amount`.
      title: o.status === "REJECTED" ? o.managerNotes : null,
      date: o.date,
      minutes: o.status === "APPROVED" ? o.approvedMinutes : o.proposedMinutes,
    })),
  ]
    .filter((update) => update.at)
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 50);

  return NextResponse.json({ updates });
}
