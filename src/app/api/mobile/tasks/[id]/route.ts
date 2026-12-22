/**
 * GET  /api/mobile/tasks/[id] — one of the employee's own tasks with its history.
 * POST /api/mobile/tasks/[id] — start, submit (note + optional photo/file) or comment.
 *   JSON { action, comment } or multipart (action, comment, document).
 * Only the assignee's actions are offered here; reviewing stays on the web.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { commentOnTask, getTask, transitionTask } from "@/lib/tasks/service";

const STATUS: Record<string, number> = { NOT_FOUND: 404, FORBIDDEN: 403, INVALID_TRANSITION: 409, CONFLICT: 409 };

async function actorFor(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return null;
  return { companyId: context.user.companyId, userId: context.user.id, role: context.user.role, email: context.user.email };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await actorFor(request);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const detail = await getTask(actor, (await params).id);
  if (!detail || !detail.relation.assignee) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const { task, names } = detail;
  return NextResponse.json({
    task: {
      id: task.id,
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: task.status,
      dueAt: task.dueAt,
      overdue: task.overdue,
      assignedBy: names[task.createdByUserId] ?? null,
      attachment: task.attachment ? { id: task.attachment.id, fileName: task.attachment.fileName, mimeType: task.attachment.mimeType } : null,
      actions: detail.actions.filter((action) => action === "start" || action === "submit"),
      events: task.events.map((event) => ({
        id: event.id,
        type: event.type,
        actor: event.actorUserId ? names[event.actorUserId] ?? null : null,
        mine: event.actorUserId === actor.userId,
        comment: event.comment,
        attachment: event.attachment ? { id: event.attachment.id, fileName: event.attachment.fileName, mimeType: event.attachment.mimeType } : null,
        at: event.createdAt,
      })),
    },
  });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await actorFor(request);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const taskId = (await params).id;
  const multipart = (request.headers.get("content-type") ?? "").startsWith("multipart/form-data");
  let action = "";
  let comment: unknown = null;
  let file: unknown = null;
  if (multipart) {
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
    action = String(form.get("action") ?? "");
    comment = form.get("comment");
    file = form.get("document");
  } else {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
    action = String((body as Record<string, unknown>).action ?? "");
    comment = (body as Record<string, unknown>).comment;
  }

  const result = action === "comment"
    ? await commentOnTask(actor, taskId, comment)
    : action === "start" || action === "submit"
      ? await transitionTask(actor, taskId, { action, comment, file })
      : { ok: false as const, error: "INVALID_TRANSITION" as const };
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 422 });
  return NextResponse.json({ ok: true });
}
