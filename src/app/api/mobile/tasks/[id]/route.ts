/**
 * GET  /api/mobile/tasks/[id] — one of the employee's own tasks with its checklist and history.
 * POST /api/mobile/tasks/[id] — the assignee's actions:
 *   start · submit (outcome DONE / NOT_DONE, comment, up to 5 files) · check (itemId, done) · comment.
 *   JSON { action, … } or multipart (action, outcome, comment, documents[]).
 * Reviewing stays on the web.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { commentOnTask, getTask, setChecklistItem, transitionTask } from "@/lib/tasks/service";

const STATUS: Record<string, number> = { NOT_FOUND: 404, FORBIDDEN: 403, INVALID_TRANSITION: 409, CONFLICT: 409 };

async function actorFor(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return null;
  return { companyId: context.user.companyId, userId: context.user.id, role: context.user.role, email: context.user.email };
}

const fileJson = (f: { attachment: { id: string; fileName: string; mimeType: string } }) => ({ id: f.attachment.id, fileName: f.attachment.fileName, mimeType: f.attachment.mimeType });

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
      requiresPhoto: task.requiresPhoto,
      lastOutcome: task.lastOutcome,
      assignedBy: names[task.createdByUserId] ?? null,
      files: task.files.map(fileJson),
      // Kept for app 1.0.8, which shows one brief file.
      attachment: task.files[0] ? fileJson(task.files[0]) : null,
      checklist: task.checklist.map((item) => ({ id: item.id, label: item.label, done: item.done })),
      canChecklist: detail.canChecklist,
      actions: detail.actions.filter((action) => action === "start" || action === "submit"),
      events: task.events.map((event) => ({
        id: event.id,
        type: event.type,
        actor: event.actorUserId ? names[event.actorUserId] ?? null : null,
        mine: event.actorUserId === actor.userId,
        outcome: event.outcome,
        comment: event.comment,
        files: event.files.map(fileJson),
        attachment: event.files[0] ? fileJson(event.files[0]) : null,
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
  let body: Record<string, unknown> = {};
  let files: unknown[] = [];
  if (multipart) {
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
    body = { action: form.get("action"), outcome: form.get("outcome"), comment: form.get("comment") };
    files = [...form.getAll("documents"), ...form.getAll("document")];
  } else {
    const json = await request.json().catch(() => null);
    if (!json || typeof json !== "object") return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
    body = json as Record<string, unknown>;
  }
  const action = String(body.action ?? "");
  const result =
    action === "comment" ? await commentOnTask(actor, taskId, body.comment)
    : action === "check" ? await setChecklistItem(actor, taskId, String(body.itemId ?? ""), body.done === true)
    : action === "start" || action === "submit" ? await transitionTask(actor, taskId, { action, comment: body.comment, outcome: body.outcome, files })
    : { ok: false as const, error: "INVALID_TRANSITION" as const };
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 422 });
  return NextResponse.json({ ok: true });
}
