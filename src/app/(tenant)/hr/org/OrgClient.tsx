"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { applyStructureAction, setDirectManagerAction, type OrgResult } from "./actions";

type Person = { id: string; name: string; code: string; title: string | null; place: string; manager: string | null };
const AUTO = "auto";

export function AssignManager({ people }: { people: Person[] }) {
  const t = useTranslations("orgStructure");
  const [managerId, setManagerId] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<OrgResult | null>(null);
  const [busy, start] = useTransition();
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((p) => p.id !== managerId && (!q || [p.name, p.code, p.title ?? "", p.place].some((x) => x.toLowerCase().includes(q)))).sort((a, b) => Number(picked.has(b.id)) - Number(picked.has(a.id))).slice(0, 60);
    // Ticking a box must not move the row under the finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, query, managerId]);
  const toggle = (id: string) => setPicked((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next; });
  const save = () => start(async () => {
    const answer = await setDirectManagerAction([...picked].filter((id) => id !== managerId), managerId === AUTO ? null : managerId);
    setResult(answer);
    if (answer.ok) setPicked(new Set());
  });
  return (
    <Card className="border-border p-4 sm:p-5">
      <h2 className="text-base font-semibold text-foreground">{t("assign")}</h2>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">{t("assignHint")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="org-manager">{t("manager")}</Label>
          <select id="org-manager" value={managerId} onChange={(e) => { setManagerId(e.target.value); setResult(null); }} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value="" disabled>{t("chooseManager")}</option>
            <option value={AUTO}>{t("auto")}</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.title ? ` · ${p.title}` : ""}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="org-search">{t("search")}</Label>
          <Input id="org-search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <ul className="mt-3 max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border">
        {shown.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-muted">
              <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1"><span className="font-medium">{p.name}</span><span className="block text-xs text-muted-foreground">{[p.title, p.place].filter(Boolean).join(" · ")}</span></span>
              <span className="shrink-0 text-xs text-muted-foreground">{p.manager ? t("currentManager", { name: p.manager }) : t("noManager")}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={busy || !managerId || picked.size === 0}><Save className="me-1.5 h-4 w-4" />{t("save")}</Button>
        <span className="text-sm text-muted-foreground">{t("selected", { count: picked.size })}</span>
        {result?.ok && <span role="status" className="text-sm font-medium text-emerald-700">{t("saved")}</span>}
        {result && !result.ok && <span role="alert" className="text-sm text-destructive">{t(`error_${result.error}`)}</span>}
      </div>
    </Card>
  );
}

export function ApplyStructure({ id }: { id: string }) {
  const t = useTranslations("orgStructure");
  const [result, setResult] = useState<OrgResult | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => start(async () => setResult(await applyStructureAction(id)))}><Plus className="me-1.5 h-4 w-4" />{t("apply")}</Button>
      {result?.ok && result.added && <span role="status" className="text-sm font-medium text-emerald-700">{t("applied", result.added)}</span>}
      {result && !result.ok && <span role="alert" className="text-sm text-destructive">{t(`error_${result.error}`)}</span>}
    </div>
  );
}
