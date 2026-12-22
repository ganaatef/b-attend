"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addEntryAction, closeAction, openInvestigationAction, suspendAction, type InvestigationState } from "./actions";

const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

function Result({ state }: { state: InvestigationState }) {
  const t = useTranslations("investigations");
  if (!state) return null;
  const key = `msg_${state.code}`;
  return <p role={state.ok ? "status" : "alert"} className={`text-sm font-medium ${state.ok ? "text-emerald-700" : "text-destructive"}`}>{t.has(key as never) ? t(key as never) : t("msg_ERROR")}</p>;
}

export function OpenForm({ employees, today, preselect }: { employees: { id: string; name: string }[]; today: string; preselect?: string }) {
  const t = useTranslations("investigations");
  const [state, action, pending] = useActionState(openInvestigationAction, null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="employeeId">{t("employee")}</Label>
          <select id="employeeId" name="employeeId" required defaultValue={preselect ?? ""} className={field}><option value="" disabled>{t("pickEmployee")}</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
        </div>
        <div><Label htmlFor="occurredOn">{t("occurredOn")}</Label><Input id="occurredOn" name="occurredOn" type="date" required max={today} defaultValue={today} dir="ltr" /></div>
        <div><Label htmlFor="discoveredOn">{t("discoveredOn")}</Label><Input id="discoveredOn" name="discoveredOn" type="date" required max={today} defaultValue={today} dir="ltr" /></div>
      </div>
      <div><Label htmlFor="title">{t("caseTitle")}</Label><Input id="title" name="title" required minLength={3} maxLength={160} placeholder={t("caseTitleHint")} /></div>
      <div><Label htmlFor="details">{t("details")}</Label><Textarea id="details" name="details" rows={3} maxLength={4000} /></div>
      <div><Label htmlFor="question">{t("firstQuestion")}</Label><Textarea id="question" name="question" rows={2} maxLength={4000} placeholder={t("firstQuestionHint")} /></div>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={pending}>{t("refer")}</Button><Result state={state} /></div>
    </form>
  );
}

export function EntryForm({ id }: { id: string }) {
  const t = useTranslations("investigations");
  const [kind, setKind] = useState("QUESTION");
  const [state, action, pending] = useActionState(addEntryAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-wrap gap-1.5">{["QUESTION", "ANSWER", "WITNESS", "NOTE"].map((k) => <button key={k} type="button" className="ba-pill" data-active={kind === k} onClick={() => setKind(k)}>{t(`add_${k}` as never)}</button>)}</div>
      <p className="text-xs text-muted-foreground">{t(`hint_${kind}` as never)}</p>
      {kind === "WITNESS" && <Input name="speaker" required maxLength={120} placeholder={t("witnessName")} aria-label={t("witnessName")} />}
      <Textarea name="text" required minLength={2} maxLength={4000} rows={3} aria-label={t(`add_${kind}` as never)} />
      <div className="flex flex-wrap items-center gap-3">
        <Input name="file" type="file" accept="application/pdf,image/*" aria-label={t("evidence")} className="max-w-xs" />
        <Button type="submit" size="sm" disabled={pending}>{t("addEntry")}</Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function SuspendForm({ id, from, until, today, max }: { id: string; from: string | null; until: string | null; today: string; max: string | null }) {
  const t = useTranslations("investigations");
  const [state, action, pending] = useActionState(suspendAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-3">
        <div><Label htmlFor="from">{t("from")}</Label><Input id="from" name="from" type="date" required defaultValue={from ?? today} readOnly={Boolean(from)} dir="ltr" /></div>
        <div><Label htmlFor="until">{t("until")}</Label><Input id="until" name="until" type="date" required defaultValue={until ?? ""} min={from ?? today} max={max ?? undefined} dir="ltr" /></div>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>{from ? t("suspendUpdate") : t("suspend")}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("suspendHint")}</p>
      <Result state={state} />
    </form>
  );
}

export function CloseForm({ id, items }: { id: string; items: { id: string; title: string }[] }) {
  const t = useTranslations("investigations");
  const [outcome, setOutcome] = useState("NO_ACTION");
  const [state, action, pending] = useActionState(closeAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="outcome" value={outcome} />
      <div className="flex flex-wrap gap-1.5">{["NO_ACTION", "PENALTY", "TERMINATION_REFERRAL"].map((o) => <button key={o} type="button" className="ba-pill" data-active={outcome === o} onClick={() => setOutcome(o)}>{t(`outcome_${o}` as never)}</button>)}</div>
      {outcome === "PENALTY" && (items.length > 0
        ? <select name="policyItemId" required defaultValue="" aria-label={t("policyItem")} className={field}><option value="" disabled>{t("policyItem")}</option>{items.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</select>
        : <p className="text-sm text-amber-800">{t("needPolicy")}</p>)}
      {outcome === "TERMINATION_REFERRAL" && <p className="text-sm text-amber-800">{t("terminationNote")}</p>}
      <Textarea name="notes" required minLength={3} maxLength={4000} rows={3} placeholder={t("closeNotes")} aria-label={t("closeNotes")} />
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" size="sm" disabled={pending || (outcome === "PENALTY" && items.length === 0)}>{t("closeCase")}</Button><Result state={state} /></div>
    </form>
  );
}
