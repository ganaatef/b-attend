"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DocumentField } from "@/components/forms/DocumentField";
import { createTaskAction, type TaskFormState } from "../actions";

export function NewTaskForm({ employees, minDate, preselect }: { employees: Array<{ id: string; label: string }>; minDate: string; preselect?: string }) {
  const t = useTranslations("tasks");
  const [state, action, pending] = useActionState<TaskFormState, FormData>(createTaskAction, null);
  const errorKey = state && !state.ok && state.error ? `error_${state.error}` : null;
  const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="assignee">{t("assignee")}</Label>
        <select id="assignee" name="assigneeEmployeeId" required defaultValue={preselect ?? ""} className={field}>
          <option value="" disabled>{t("chooseEmployee")}</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
        </select>
      </div>
      <div>
        <Label htmlFor="title">{t("taskTitle")}</Label>
        <Input id="title" name="title" required maxLength={160} placeholder={t("taskTitleHint")} />
      </div>
      <div>
        <Label htmlFor="description">{t("description")}</Label>
        <Textarea id="description" name="description" maxLength={4000} rows={4} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="priority">{t("priority")}</Label>
          <select id="priority" name="priority" defaultValue="MEDIUM" className={field}>
            {(["LOW", "MEDIUM", "HIGH", "URGENT"] as const).map((p) => <option key={p} value={p}>{t(`priority_${p}`)}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="dueDate">{t("dueDate")}</Label>
          <Input id="dueDate" name="dueDate" type="date" min={minDate} dir="ltr" />
        </div>
        <div>
          <Label htmlFor="dueTime">{t("dueTime")}</Label>
          <Input id="dueTime" name="dueTime" type="time" defaultValue="17:00" dir="ltr" />
        </div>
      </div>
      <DocumentField required={false} id="task-brief" hint={t("briefHint")} />
      {errorKey && <p role="alert" className="text-sm text-destructive">{t.has(errorKey as never) ? t(errorKey as never) : t("error_GENERIC")}</p>}
      <Button type="submit" disabled={pending}><Send className="me-1.5 h-4 w-4" />{pending ? t("sending") : t("assign")}</Button>
    </form>
  );
}
