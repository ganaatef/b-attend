"use client";

import { useActionState, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MultiFileField } from "@/components/forms/MultiFileField";
import { createTaskAction, type TaskFormState } from "../actions";

type Person = { id: string; name: string; code: string; division: string | null; branch: string | null; department: string | null };

export function NewTaskForm({ employees, minDate, preselect }: { employees: Person[]; minDate: string; preselect?: string }) {
  const t = useTranslations("tasks");
  const [state, action, pending] = useActionState<TaskFormState, FormData>(createTaskAction, null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(preselect ? [preselect] : []));
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const errorKey = state && !state.ok && state.error ? `error_${state.error}` : null;
  const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

  // Filter by a directorate, branch or department, or by name/code.
  const groups = useMemo(() => {
    const list: Array<{ key: string; label: string }> = [];
    const add = (kind: string, value: string | null, label: string) => { if (value && !list.some((g) => g.key === `${kind}:${value}`)) list.push({ key: `${kind}:${value}`, label: `${label}: ${value}` }); };
    for (const e of employees) { add("division", e.division, t("division")); add("branch", e.branch, t("branch")); add("department", e.department, t("department")); }
    return list.sort((a, b) => a.label.localeCompare(b.label));
  }, [employees, t]);
  const visible = employees.filter((e) => {
    if (group) {
      const [kind, value] = [group.slice(0, group.indexOf(":")), group.slice(group.indexOf(":") + 1)];
      if ((e as Record<string, unknown>)[kind] !== value) return false;
    }
    const q = query.trim().toLowerCase();
    return !q || e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q);
  });
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const allVisibleSelected = visible.length > 0 && visible.every((e) => selected.has(e.id));

  return (
    <form action={action} className="space-y-4">
      <div>
        <Label>{t("assignees")}</Label>
        <p className="mb-1.5 text-xs text-muted-foreground">{t("assigneesHint")}</p>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchEmployee")} className="ps-8" />
          </div>
          <select value={group} onChange={(e) => setGroup(e.target.value)} className="h-10 rounded-md border border-input bg-background px-2 text-sm" aria-label={t("filterGroup")}>
            <option value="">{t("filterGroup")}</option>
            {groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          </select>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs">
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => setSelected((current) => { const next = new Set(current); for (const e of visible) { if (allVisibleSelected) next.delete(e.id); else next.add(e.id); } return next; })}>
            {allVisibleSelected ? t("unselectShown") : t("selectShown", { count: visible.length })}
          </button>
          <span className="text-muted-foreground">{t("selectedCount", { count: selected.size })}</span>
        </div>
        <ul className="mt-1.5 max-h-64 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border">
          {visible.map((e) => (
            <li key={e.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/40">
                <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4 accent-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{e.name} <span className="text-xs text-muted-foreground">#{e.code}</span></span>
                  <span className="block truncate text-xs text-muted-foreground">{[e.division, e.branch, e.department].filter(Boolean).join(" · ") || "—"}</span>
                </span>
              </label>
            </li>
          ))}
          {visible.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted-foreground">{t("noMatch")}</li>}
        </ul>
        {[...selected].map((id) => <input key={id} type="hidden" name="assigneeEmployeeIds" value={id} />)}
        {selected.size > 1 && <p className="mt-1.5 text-xs text-muted-foreground">{t("batchHint", { count: selected.size })}</p>}
      </div>
      <div>
        <Label htmlFor="title">{t("taskTitle")}</Label>
        <Input id="title" name="title" required maxLength={160} placeholder={t("taskTitleHint")} />
      </div>
      <div>
        <Label htmlFor="description">{t("description")}</Label>
        <Textarea id="description" name="description" maxLength={4000} rows={3} />
      </div>
      <div>
        <Label htmlFor="checklist">{t("checklist")}</Label>
        <p className="mb-1 text-xs text-muted-foreground">{t("checklistHint")}</p>
        <Textarea id="checklist" name="checklist" rows={4} placeholder={t("checklistPlaceholder")} />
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
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="requiresPhoto" className="h-4 w-4 accent-primary" />{t("requirePhoto")}
      </label>
      <MultiFileField id="task-brief" label={t("briefLabel")} hint={t("briefHint")} max={3} />
      {errorKey && <p role="alert" className="text-sm text-destructive">{t.has(errorKey as never) ? t(errorKey as never) : t("error_GENERIC")}</p>}
      <Button type="submit" disabled={pending || selected.size === 0}><Send className="me-1.5 h-4 w-4" />{pending ? t("sending") : selected.size > 1 ? t("assignMany", { count: selected.size }) : t("assign")}</Button>
    </form>
  );
}
