"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MultiFileField } from "@/components/forms/MultiFileField";
import { PeopleField, type Person } from "@/components/tasks/PeopleField";
import { createTaskAction, type TaskFormState } from "../actions";

type Template = { id: string; name: string; title: string; description: string; priority: string; checklist: string; requiresPhoto: boolean };
const WEEKDAYS = ["SATURDAY", "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const;

export function NewTaskForm({ employees, minDate, preselect, templates = [], projects = [], openTasks = [], project }: { projects?: Array<{ id: string; name: string }>; openTasks?: Array<{ id: string; title: string }>; project?: string; employees: Person[]; minDate: string; preselect?: string; templates?: Template[] }) {
  const t = useTranslations("tasks");
  const [templateId, setTemplateId] = useState("");
  const [repeat, setRepeat] = useState("");
  const [saveTemplate, setSaveTemplate] = useState(false);
  const tpl = templates.find((x) => x.id === templateId);
  const [people, setPeople] = useState(preselect ? 1 : 0);
  const [state, action, pending] = useActionState<TaskFormState, FormData>(createTaskAction, null);
  const errorKey = state && !state.ok && state.error ? `error_${state.error}` : null;
  const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

  return (
    <form action={action} className="space-y-4">
      {templates.length > 0 && (
        <div>
          <Label htmlFor="template">{t("useTemplate")}</Label>
          <select id="template" value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={field}>
            <option value="">{t("noTemplate")}</option>
            {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
      )}
      <PeopleField onCount={setPeople} employees={employees} preselect={preselect} eachHint={(count) => t("batchHint", { count })} />
      <div key={`content-${templateId}`} className="space-y-4">
      <div>
        <Label htmlFor="title">{t("taskTitle")}</Label>
        <Input id="title" name="title" required maxLength={160} placeholder={t("taskTitleHint")} defaultValue={tpl?.title} />
      </div>
      <div>
        <Label htmlFor="description">{t("description")}</Label>
        <Textarea id="description" name="description" maxLength={4000} rows={3} defaultValue={tpl?.description} />
      </div>
      <div>
        <Label htmlFor="checklist">{t("checklist")}</Label>
        <p className="mb-1 text-xs text-muted-foreground">{t("checklistHint")}</p>
        <Textarea id="checklist" name="checklist" rows={4} placeholder={t("checklistPlaceholder")} defaultValue={tpl?.checklist} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="priority">{t("priority")}</Label>
          <select id="priority" name="priority" defaultValue={tpl?.priority ?? "MEDIUM"} className={field}>
            {(["LOW", "MEDIUM", "HIGH", "URGENT"] as const).map((p) => <option key={p} value={p}>{t(`priority_${p}`)}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="dueDate">{repeat ? t("startDate") : t("dueDate")}</Label>
          <Input id="dueDate" name="dueDate" type="date" min={minDate} dir="ltr" />
        </div>
        <div>
          <Label htmlFor="dueTime">{t("dueTime")}</Label>
          <Input id="dueTime" name="dueTime" type="time" defaultValue="17:00" dir="ltr" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="requiresPhoto" defaultChecked={tpl?.requiresPhoto} className="h-4 w-4 accent-primary" />{t("requirePhoto")}
      </label>
      </div>
      <div className="space-y-3 rounded-lg border border-border p-3">
        <div>
          <Label htmlFor="repeat">{t("repeat")}</Label>
          <select id="repeat" name="repeat" value={repeat} onChange={(e) => setRepeat(e.target.value)} className={field}>
            <option value="">{t("repeat_NONE")}</option>
            {(["DAILY", "WEEKLY", "MONTHLY"] as const).map((f) => <option key={f} value={f}>{t(`repeat_${f}`)}</option>)}
          </select>
        </div>
        {repeat === "WEEKLY" && (
          <fieldset className="flex flex-wrap gap-3">
            <legend className="sr-only">{t("repeatDays")}</legend>
            {WEEKDAYS.map((d) => (
              <label key={d} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="weekdays" value={d} className="h-4 w-4 accent-primary" />{t(`day_${d}`)}</label>
            ))}
          </fieldset>
        )}
        {repeat === "MONTHLY" && (
          <div className="max-w-[10rem]">
            <Label htmlFor="monthDay">{t("repeatMonthDay")}</Label>
            <Input id="monthDay" name="monthDay" type="number" min={1} max={28} defaultValue={1} dir="ltr" />
          </div>
        )}
        {repeat && (
          <>
            <div className="max-w-[14rem]">
              <Label htmlFor="endDate">{t("repeatEnd")}</Label>
              <Input id="endDate" name="endDate" type="date" min={minDate} dir="ltr" />
            </div>
            <p className="text-xs text-muted-foreground">{t("repeatHint")}</p>
          </>
        )}
      </div>
      {!repeat && (
        <div className="grid gap-3 sm:grid-cols-2">
          {projects.length > 0 && <div>
            <Label htmlFor="projectId">{t("project")}</Label>
            <select id="projectId" name="projectId" defaultValue={project ?? ""} className={field}><option value="">{t("noProject")}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </div>}
          {openTasks.length > 0 && <div>
            <Label htmlFor="dependsOnId">{t("dependsOn")}</Label>
            <select id="dependsOnId" name="dependsOnId" defaultValue="" className={field}><option value="">{t("noDependency")}</option>{openTasks.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>
            <p className="mt-1 text-xs text-muted-foreground">{t("dependsOnHint")}</p>
          </div>}
        </div>
      )}
      {!repeat && <MultiFileField id="task-brief" label={t("briefLabel")} hint={t("briefHint")} max={3} />}
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="saveTemplate" checked={saveTemplate} onChange={(e) => setSaveTemplate(e.target.checked)} className="h-4 w-4 accent-primary" />{t("saveTemplate")}
        </label>
        {saveTemplate && <Input name="templateName" required maxLength={80} placeholder={t("templateName")} aria-label={t("templateName")} />}
      </div>
      {errorKey && <p role="alert" className="text-sm text-destructive">{t.has(errorKey as never) ? t(errorKey as never) : t("error_GENERIC")}</p>}
      <Button type="submit" disabled={pending || people === 0}><Send className="me-1.5 h-4 w-4" />{pending ? t("sending") : repeat ? t("createRepeat") : people > 1 ? t("assignMany", { count: people }) : t("assign")}</Button>
    </form>
  );
}
