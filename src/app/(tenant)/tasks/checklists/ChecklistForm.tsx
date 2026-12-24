"use client";

/** A new work checklist (pick people), or changes to one employee's. */
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PeopleField, type Person } from "@/components/tasks/PeopleField";
import { saveChecklistAction, type TaskFormState } from "../actions";

const WEEKDAYS = ["SATURDAY", "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const;

export function ChecklistForm({ employees, preselect, checklist }: { employees?: Person[]; preselect?: string; checklist?: { id: string; title: string; items: string[]; weekdays: string[]; dueTime: string } }) {
  const t = useTranslations("tasks");
  const [state, action, pending] = useActionState<TaskFormState, FormData>(saveChecklistAction, null);
  const key = state && !state.ok ? `error_${state.error}` : "";
  return (
    <form action={action} className="space-y-4">
      {checklist && <input type="hidden" name="id" value={checklist.id} />}
      {employees && <PeopleField employees={employees} preselect={preselect} eachHint={(count) => t("checklistEach", { count })} />}
      <div>
        <Label htmlFor="title">{t("checklistName")}</Label>
        <Input id="title" name="title" required maxLength={160} placeholder={t("checklistNameHint")} defaultValue={checklist?.title} />
      </div>
      <div>
        <Label htmlFor="items">{t("checklistItems")}</Label>
        <p className="mb-1 text-xs text-muted-foreground">{t("checklistItemsHint")}</p>
        <Textarea id="items" name="items" required rows={7} placeholder={t("checklistItemsPlaceholder")} defaultValue={checklist?.items.join("\n")} />
      </div>
      <fieldset>
        <legend className="text-sm font-medium">{t("checklistDays")}</legend>
        <p className="mb-1.5 text-xs text-muted-foreground">{t("checklistDaysHint")}</p>
        <div className="flex flex-wrap gap-3">
          {WEEKDAYS.map((d) => (
            <label key={d} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="weekdays" value={d} defaultChecked={checklist?.weekdays.includes(d)} className="h-4 w-4 accent-primary" />{t(`day_${d}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="max-w-[10rem]">
        <Label htmlFor="dueTime">{t("checklistDue")}</Label>
        <Input id="dueTime" name="dueTime" type="time" defaultValue={checklist?.dueTime ?? "23:59"} dir="ltr" />
      </div>
      {key && <p role="alert" className="text-sm text-destructive">{t.has(key as never) ? t(key as never) : t("error_GENERIC")}</p>}
      <Button type="submit" disabled={pending}>{t("save")}</Button>
    </form>
  );
}
