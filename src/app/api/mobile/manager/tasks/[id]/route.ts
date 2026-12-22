/**
 * B-Attend Staff (managers): one team task.
 * GET — the task, its report (photos/files), checklist and history.
 * POST { action: approve | request_changes | cancel, comment } — the decision;
 * { action: comment, comment }; { action: edit, title, description, priority, dueYmd, dueTime, projectId, assigneeEmployeeId }.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { companyInstant, taskFailure } from "@/lib/tasks/mobile";
import { tenantYmd } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { commentOnTask, editTask, getTask, transitionTask } from "@/lib/tasks/service";

const fileJson = (f: { attachment: { id: string; fileName: string; mimeType: string } }) => ({ id: f.attachment.id, fileName: f.attachment.fileName, mimeType: f.attachment.mimeType });

async function actorFor(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return null;
  return { companyId: context.user.companyId, userId: context.user.id, role: context.user.role, email: context.user.email };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await actorFor(request);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const detail = await getTask(actor, (await params).id);
  if (!detail || !detail.relation.viewer) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const { task, names } = detail;
  const timeZone = await getCompanyTimeZone(actor.companyId);
  return NextResponse.json({
    task: {
      id: task.id,
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: task.status,
      dueAt: task.dueAt,
      overdue: task.overdue,
      // Due day and time on the company's clock, for the edit form.
      dueYmd: task.dueAt ? tenantYmd(task.dueAt, timeZone) : null,
      dueTime: task.dueAt ? task.dueAt.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }) : null,
      project: task.project ? { id: task.project.id, name: task.project.name } : null,
      waitingFor: task.dependsOn && !["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.dependsOn.status) ? task.dependsOn.title : null,
      canEdit: detail.relation.reviewer && !["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.status),
      assigneeEmployeeId: task.assigneeEmployeeId,
      requiresPhoto: task.requiresPhoto,
      lastOutcome: task.lastOutcome,
      assignee: { name: task.assignee.arabicName || task.assignee.fullName, code: task.assignee.employeeCode, place: [task.assignee.division?.name, task.assignee.branch?.name, task.assignee.department?.name].filter(Boolean).join(" · ") },
      assignedBy: names[task.createdByUserId] ?? null,
      files: task.files.map(fileJson),
      checklist: task.checklist.map((item) => ({ id: item.id, label: item.label, done: item.done })),
      // Only the review decisions are offered in the app.
      actions: detail.actions.filter((action) => action === "approve" || action === "request_changes" || action === "cancel"),
      events: task.events.map((event) => ({
        id: event.id,
        type: event.type,
        actor: event.actorUserId ? names[event.actorUserId] ?? null : null,
        mine: event.actorUserId === actor.userId,
        outcome: event.outcome,
        comment: event.comment,
        files: event.files.map(fileJson),
        at: event.createdAt,
      })),
    },
  });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await actorFor(request);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const action = String(body?.action ?? "");
  const id = (await params).id;
  if (action === "comment") {
    const result = await commentOnTask(actor, id, body?.comment);
    return result.ok ? NextResponse.json({ ok: true }) : taskFailure(result.error);
  }
  if (action === "edit") {
    const result = await editTask(actor, id, { title: body?.title, description: body?.description, priority: body?.priority, dueAt: await companyInstant(actor.companyId, body?.dueYmd, body?.dueTime), projectId: body?.projectId, assigneeEmployeeId: body?.assigneeEmployeeId });
    return result.ok ? NextResponse.json({ ok: true }) : taskFailure(result.error);
  }
  if (action !== "approve" && action !== "request_changes" && action !== "cancel") return NextResponse.json({ error: "INVALID_TRANSITION" }, { status: 409 });
  const result = await transitionTask(actor, id, { action, comment: body?.comment });
  if (!result.ok) return taskFailure(result.error);
  return NextResponse.json({ ok: true, status: result.status });
}
