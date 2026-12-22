"use server";

/** Task form actions (manager and assignee). Every rule is enforced in src/lib/tasks. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { commentOnTask, createTasks, setChecklistItem, transitionTask, type TaskError } from "@/lib/tasks/service";
import type { TaskActor } from "@/lib/tasks/access";
import type { TaskAction } from "@/lib/tasks/workflow";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { isYmd, zonedDateTime } from "@/lib/time/tenant-time";

export type TaskFormState = { ok: boolean; error?: TaskError | "UNAUTHENTICATED" } | null;

async function actor(): Promise<TaskActor | null> {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return null;
  return { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email };
}

function refresh(taskId?: string) {
  if (taskId) {
    revalidatePath(`/tasks/${taskId}`);
    revalidatePath(`/my-tasks/${taskId}`);
  }
  revalidatePath("/tasks");
  revalidatePath("/my-tasks");
}

export async function createTaskAction(_prev: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const who = await actor();
  if (!who) return { ok: false, error: "UNAUTHENTICATED" };
  const dueDate = String(formData.get("dueDate") ?? "");
  const dueTime = String(formData.get("dueTime") ?? "") || "17:00";
  let dueAt: Date | null | "invalid" = null;
  if (dueDate) {
    dueAt = isYmd(dueDate) && /^\d{2}:\d{2}$/.test(dueTime) ? zonedDateTime(dueDate, dueTime, await getCompanyTimeZone(who.companyId)) : "invalid";
  }
  const result = await createTasks(who, {
    title: formData.get("title"),
    description: formData.get("description"),
    priority: formData.get("priority"),
    dueAt: dueAt === "invalid" ? "not-a-date" : dueAt,
    assigneeEmployeeIds: formData.getAll("assigneeEmployeeIds"),
    checklist: formData.get("checklist"),
    requiresPhoto: formData.get("requiresPhoto"),
    files: formData.getAll("documents"),
  });
  if (!result.ok) return { ok: false, error: result.error };
  refresh();
  redirect(result.ids.length === 1 ? `/tasks/${result.id}` : "/tasks");
}

const ACTIONS = new Set<TaskAction>(["start", "submit", "approve", "request_changes", "cancel"]);

export async function taskTransitionAction(_prev: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const who = await actor();
  if (!who) return { ok: false, error: "UNAUTHENTICATED" };
  const taskId = String(formData.get("taskId") ?? "");
  const action = String(formData.get("action") ?? "") as TaskAction;
  if (!ACTIONS.has(action)) return { ok: false, error: "INVALID_TRANSITION" };
  const result = await transitionTask(who, taskId, {
    action,
    comment: formData.get("comment"),
    outcome: formData.get("outcome"),
    files: formData.getAll("documents"),
  });
  if (!result.ok) return { ok: false, error: result.error };
  refresh(taskId);
  return { ok: true };
}

export async function taskCommentAction(_prev: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const who = await actor();
  if (!who) return { ok: false, error: "UNAUTHENTICATED" };
  const taskId = String(formData.get("taskId") ?? "");
  const result = await commentOnTask(who, taskId, formData.get("comment"));
  if (!result.ok) return { ok: false, error: result.error };
  refresh(taskId);
  return { ok: true };
}

export async function taskChecklistAction(taskId: string, itemId: string, done: boolean): Promise<TaskFormState> {
  const who = await actor();
  if (!who) return { ok: false, error: "UNAUTHENTICATED" };
  const result = await setChecklistItem(who, taskId, itemId, done);
  if (!result.ok) return { ok: false, error: result.error };
  refresh(taskId);
  return { ok: true };
}
