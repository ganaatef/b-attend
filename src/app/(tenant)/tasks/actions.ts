"use server";

/** Task form actions (manager and assignee). Every rule is enforced in src/lib/tasks. */
import { revalidatePath } from "next/cache";
import { logTenantEvent } from "@/lib/auth/audit";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { createRecurrence, createTemplate, deleteTemplate, setRecurrenceActive, type RecurrenceError } from "@/lib/tasks/recurrence";
import { createChecklist, editChecklist, setChecklistActive } from "@/lib/tasks/checklists";
import { createProject, setProjectClosed } from "@/lib/tasks/projects";
import { commentOnTask, createTasks, editTask, setChecklistItem, transitionTask, type TaskError } from "@/lib/tasks/service";
import type { TaskActor } from "@/lib/tasks/access";
import type { TaskAction } from "@/lib/tasks/workflow";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { isYmd, zonedDateTime } from "@/lib/time/tenant-time";

export type TaskFormState = { ok: boolean; error?: TaskError | RecurrenceError | "UNAUTHENTICATED" } | null;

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
  // Optionally keep this task's content as a template for next time.
  if (formData.get("saveTemplate") === "on") {
    const saved = await createTemplate(who, { name: formData.get("templateName"), title: formData.get("title"), description: formData.get("description"), priority: formData.get("priority"), checklist: formData.get("checklist"), requiresPhoto: formData.get("requiresPhoto") });
    if (!saved.ok) return { ok: false, error: saved.error };
    await logTemplate(who, saved.id, String(formData.get("templateName") ?? ""));
  }
  const repeat = String(formData.get("repeat") ?? "");
  if (repeat) {
    const rec = await createRecurrence(who, {
      title: formData.get("title"),
      description: formData.get("description"),
      priority: formData.get("priority"),
      checklist: formData.get("checklist"),
      requiresPhoto: formData.get("requiresPhoto"),
      assigneeEmployeeIds: formData.getAll("assigneeEmployeeIds"),
      frequency: repeat,
      weekdays: formData.getAll("weekdays"),
      monthDay: formData.get("monthDay"),
      dueTime: formData.get("dueTime") || "17:00",
      startYmd: formData.get("dueDate") || undefined,
      endYmd: formData.get("endDate") || undefined,
    });
    if (!rec.ok) return { ok: false, error: rec.error };
    refresh();
    revalidatePath("/tasks/recurring");
    redirect("/tasks/recurring");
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
    projectId: formData.get("projectId"),
    dependsOnId: formData.get("dependsOnId"),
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

export async function editTaskAction(_prev: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const who = await actor();
  if (!who) return { ok: false, error: "UNAUTHENTICATED" };
  const taskId = String(formData.get("taskId") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  const dueTime = String(formData.get("dueTime") ?? "") || "17:00";
  const dueAt = !dueDate ? null : isYmd(dueDate) && /^\d{2}:\d{2}$/.test(dueTime) ? zonedDateTime(dueDate, dueTime, await getCompanyTimeZone(who.companyId)) : "not-a-date";
  const result = await editTask(who, taskId, { title: formData.get("title"), description: formData.get("description"), priority: formData.get("priority"), dueAt, projectId: formData.get("projectId"), assigneeEmployeeId: formData.get("assigneeEmployeeId") });
  if (!result.ok) return { ok: false, error: result.error };
  refresh(taskId);
  return { ok: true };
}

export async function createProjectAction(formData: FormData): Promise<void> {
  const who = await actor();
  if (!who) return;
  await createProject(who, { name: String(formData.get("name") ?? ""), dueOn: String(formData.get("dueOn") ?? "") });
  revalidatePath("/tasks/projects");
}

export async function closeProjectAction(formData: FormData): Promise<void> {
  const who = await actor();
  if (!who) return;
  await setProjectClosed(who, String(formData.get("id") ?? ""), formData.get("closed") === "1");
  revalidatePath("/tasks/projects");
}

async function logTemplate(who: TaskActor, id: string, name: string) {
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "TASK_TEMPLATE_CREATED", entityType: "TaskTemplate", entityId: id, afterData: { name } });
}

export async function recurrenceActiveAction(formData: FormData): Promise<void> {
  const who = await actor();
  if (!who) return;
  await setRecurrenceActive(who, String(formData.get("id") ?? ""), formData.get("active") === "true");
  revalidatePath("/tasks/recurring");
}

/** A new work checklist, or changes to one (hidden "id"). */
export async function saveChecklistAction(_prev: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const who = await actor();
  if (!who) return { ok: false, error: "UNAUTHENTICATED" };
  const id = String(formData.get("id") ?? "");
  const input = { title: formData.get("title"), items: formData.get("items"), weekdays: formData.getAll("weekdays"), dueTime: formData.get("dueTime") };
  const result = id ? await editChecklist(who, id, input) : await createChecklist(who, { ...input, assigneeEmployeeIds: formData.getAll("assigneeEmployeeIds") });
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/my-tasks");
  revalidatePath("/tasks/checklists");
  redirect(id ? `/tasks/checklists/${id}` : "/tasks/checklists");
}

export async function checklistActiveAction(formData: FormData): Promise<void> {
  const who = await actor();
  if (!who) return;
  const id = String(formData.get("id") ?? "");
  await setChecklistActive(who, id, formData.get("active") === "true");
  revalidatePath("/tasks/checklists");
  revalidatePath(`/tasks/checklists/${id}`);
}

export async function deleteTemplateAction(formData: FormData): Promise<void> {
  const who = await actor();
  if (!who) return;
  await deleteTemplate(who, String(formData.get("id") ?? ""));
  revalidatePath("/tasks/recurring");
  revalidatePath("/tasks/new");
}
