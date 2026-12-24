"use client";

/** The manager's people, searchable, posted as assigneeEmployeeIds. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type Person = { id: string; name: string; code: string; division: string | null; branch: string | null; department: string | null };

export function PeopleField({ employees, preselect, eachHint, onCount }: { onCount?: (count: number) => void; employees: Person[]; preselect?: string; /** Shown when several are chosen. */ eachHint: (count: number) => ReactNode }) {
  const t = useTranslations("tasks");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(preselect ? [preselect] : []));
  useEffect(() => onCount?.(selected.size), [selected, onCount]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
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
        {selected.size > 1 && <p className="mt-1.5 text-xs text-muted-foreground">{eachHint(selected.size)}</p>}
      </div>
  );
}
