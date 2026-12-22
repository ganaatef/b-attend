"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Plus, Save, Search, Trash2, UserCog, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createDivisionAction, deleteDivisionAction, setDivisionMembersAction, updateDivisionAction, type DivisionFormState } from "./actions";

function ErrorText({ state }: { state: DivisionFormState }) {
  const t = useTranslations("divisions");
  if (!state || state.ok || !state.error) return null;
  const message = state.error === "IN_DEPARTMENT_OF_DIVISION" ? t("error_IN_DEPARTMENT_OF_DIVISION", { name: state.detail ?? "" }) : t(`error_${state.error}` as "error_NOT_FOUND");
  return <p role="alert" className="text-sm text-destructive">{message}</p>;
}

export function CreateDivisionForm() {
  const t = useTranslations("divisions");
  const [state, action, pending] = useActionState<DivisionFormState, FormData>(createDivisionAction, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end" key={state?.ok ? Date.now() : "new"}>
      <div>
        <Label htmlFor="division-name">{t("name")}</Label>
        <Input id="division-name" name="name" required maxLength={120} placeholder={t("namePlaceholder")} />
      </div>
      <div>
        <Label htmlFor="division-code">{t("code")}</Label>
        <Input id="division-code" name="code" maxLength={20} dir="ltr" />
      </div>
      <Button type="submit" disabled={pending}><Plus className="me-1.5 h-4 w-4" />{t("create")}</Button>
      <div className="sm:col-span-3"><ErrorText state={state} /></div>
    </form>
  );
}

type Person = { id: string; name: string; code: string; branch: string | null; department: string | null; divisionId: string | null; lockedTo: string | null };

export function DivisionEditor({ division, branches, departments, users, people }: {
  division: { id: string; name: string; code: string | null; description: string | null; managerUserId: string | null; active: boolean; branchIds: string[]; departmentIds: string[]; employeeCount: number };
  branches: Array<{ id: string; name: string }>;
  departments: Array<{ id: string; name: string; elsewhere: string | null }>;
  users: Array<{ id: string; label: string }>;
  people: Person[];
}) {
  const t = useTranslations("divisions");
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<DivisionFormState, FormData>(updateDivisionAction.bind(null, division.id), null);
  const [membersState, setMembersState] = useState<DivisionFormState>(null);
  const [busy, start] = useTransition();
  const [query, setQuery] = useState("");
  const members = people.filter((p) => p.divisionId === division.id);
  const manager = users.find((u) => u.id === division.managerUserId);
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((p) => p.divisionId !== division.id && !p.lockedTo && (!q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))).slice(0, 50);
  }, [people, division.id, query]);
  const changeMembers = (add: string[], remove: string[]) => start(async () => setMembersState(await setDivisionMembersAction(division.id, add, remove)));

  return (
    <Card className={`border-border ${division.active ? "" : "opacity-70"}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 p-4 text-start">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold text-foreground">
            {division.name}
            {division.code && <span className="text-xs text-muted-foreground" dir="ltr">{division.code}</span>}
            {!division.active && <Badge variant="outline" className="text-xs">{t("inactive")}</Badge>}
          </p>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><UserCog className="h-3 w-3" />{manager ? manager.label.split(" · ")[0] : t("noManager")}</span>
            <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" />{t("peopleCount", { count: division.employeeCount })}</span>
            <span>{t("branchesCount", { count: division.branchIds.length })}</span>
            <span>{t("departmentsCount", { count: division.departmentIds.length })}</span>
          </p>
        </div>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-5 border-t border-border p-4">
          <form action={action} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
              <div><Label htmlFor={`n-${division.id}`}>{t("name")}</Label><Input id={`n-${division.id}`} name="name" defaultValue={division.name} required maxLength={120} /></div>
              <div><Label htmlFor={`c-${division.id}`}>{t("code")}</Label><Input id={`c-${division.id}`} name="code" defaultValue={division.code ?? ""} maxLength={20} dir="ltr" /></div>
            </div>
            <div>
              <Label htmlFor={`m-${division.id}`}>{t("manager")}</Label>
              <p className="mb-1 text-xs text-muted-foreground">{t("managerHint")}</p>
              <select id={`m-${division.id}`} name="managerUserId" defaultValue={division.managerUserId ?? ""} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">{t("noManager")}</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-foreground">{t("branches")}</legend>
              <p className="mb-1.5 text-xs text-muted-foreground">{t("branchesHint")}</p>
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => (
                  <label key={b.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                    <input type="checkbox" name="branchIds" value={b.id} defaultChecked={division.branchIds.includes(b.id)} className="accent-primary" />{b.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-medium text-foreground">{t("departments")}</legend>
              <p className="mb-1.5 text-xs text-muted-foreground">{t("departmentsHint")}</p>
              <div className="flex flex-wrap gap-2">
                {departments.map((d) => (
                  <label key={d.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5" title={d.elsewhere ? t("departmentElsewhere", { name: d.elsewhere }) : undefined}>
                    <input type="checkbox" name="departmentIds" value={d.id} defaultChecked={division.departmentIds.includes(d.id)} className="accent-primary" />
                    {d.name}{d.elsewhere && <span className="text-xs text-muted-foreground">({d.elsewhere})</span>}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={division.active} className="accent-primary" />{t("active")}</label>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={pending}><Save className="me-1.5 h-4 w-4" />{t("save")}</Button>
              {state?.ok && <span className="text-sm text-emerald-700">{t("saved")}</span>}
              <ErrorText state={state} />
            </div>
          </form>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">{t("people")} ({members.length})</h3>
            <p className="text-xs text-muted-foreground">{t("peopleHint")}</p>
            {members.length > 0 && (
              <ul className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border">
                {members.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0"><span className="font-medium">{p.name}</span> <span className="text-xs text-muted-foreground">#{p.code} · {[p.branch, p.department].filter(Boolean).join(" · ") || "—"}</span></span>
                    {p.lockedTo === division.id
                      ? <span className="shrink-0 text-xs text-muted-foreground">{t("viaDepartment")}</span>
                      : <button type="button" disabled={busy} onClick={() => changeMembers([], [p.id])} className="shrink-0 text-xs text-destructive hover:underline">{t("remove")}</button>}
                  </li>
                ))}
              </ul>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("addPeople")} className="ps-8" />
            </div>
            {query.trim() && (
              <ul className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border">
                {candidates.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0"><span className="font-medium">{p.name}</span> <span className="text-xs text-muted-foreground">#{p.code} · {p.branch ?? "—"}</span></span>
                    <button type="button" disabled={busy} onClick={() => changeMembers([p.id], [])} className="shrink-0 text-xs font-medium text-primary hover:underline">{t("addOne")}</button>
                  </li>
                ))}
                {candidates.length === 0 && <li className="px-3 py-3 text-center text-xs text-muted-foreground">{t("noCandidates")}</li>}
              </ul>
            )}
            <ErrorText state={membersState} />
          </section>

          <div className="flex justify-end border-t border-border pt-3">
            <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={busy}
              onClick={() => { if (confirm(t("deleteConfirm"))) start(async () => { await deleteDivisionAction(division.id); }); }}>
              <Trash2 className="me-1.5 h-3.5 w-3.5" />{t("delete")}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
