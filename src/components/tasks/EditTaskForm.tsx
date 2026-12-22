"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { editTaskAction, type TaskFormState } from "@/app/(tenant)/tasks/actions";

export type EditTaskValues = { id: string; title: string; description: string; priority: string; dueDate: string; dueTime: string; projectId: string; assigneeId: string };

/** The manager corrects an open task or gives it to someone else. */
export function EditTaskForm({ task, employees, projects }: { task: EditTaskValues; employees: Array<{ id: string; name: string }>; projects: Array<{ id: string; name: string }> }) {
  const t = useTranslations("tasks");
  const [state, action, pending] = useActionState<TaskFormState, FormData>(editTaskAction, null);
  const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
  const key = state && !state.ok ? `error_${state.error}` : "";
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="taskId" value={task.id} />
      <div><Label htmlFor="edit-title">{t("taskTitle")}</Label><Input id="edit-title" name="title" required maxLength={160} defaultValue={task.title} /></div>
      <div><Label htmlFor="edit-description">{t("description")}</Label><Textarea id="edit-description" name="description" maxLength={4000} rows={3} defaultValue={task.description} /></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><Label htmlFor="edit-priority">{t("priority")}</Label><select id="edit-priority" name="priority" defaultValue={task.priority} className={field}>{(["LOW", "MEDIUM", "HIGH", "URGENT"] as const).map((p) => <option key={p} value={p}>{t(`priority_${p}`)}</option>)}</select></div>
        <div><Label htmlFor="edit-due">{t("dueDate")}</Label><Input id="edit-due" name="dueDate" type="date" defaultValue={task.dueDate} dir="ltr" /></div>
        <div><Label htmlFor="edit-time">{t("dueTime")}</Label><Input id="edit-time" name="dueTime" type="time" defaultValue={task.dueTime} dir="ltr" /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="edit-assignee">{t("assignee")}</Label><select id="edit-assignee" name="assigneeEmployeeId" defaultValue={task.assigneeId} className={field}>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select><p className="mt-1 text-xs text-muted-foreground">{t("reassignHint")}</p></div>
        <div><Label htmlFor="edit-project">{t("project")}</Label><select id="edit-project" name="projectId" defaultValue={task.projectId} className={field}><option value="">{t("noProject")}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{t("saveEdit")}</Button>
        {state?.ok && <p role="status" className="text-sm font-medium text-emerald-700">{t("editSaved")}</p>}
        {key && <p role="alert" className="text-sm text-destructive">{t.has(key as never) ? t(key as never) : t("error_GENERIC")}</p>}
      </div>
    </form>
  );
}
