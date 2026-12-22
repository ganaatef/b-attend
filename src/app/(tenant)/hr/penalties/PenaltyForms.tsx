"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Pencil, Plus, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { decidePenaltyAction, deductPenaltyAction, newPenaltyAction, savePolicyItemAction, uploadPolicyFileAction, uploadPolicySheetAction, type PenaltyState } from "./actions";

const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const STEPS = ["0", "0.25", "0.5", "1", "2", "3", "4", "5"];

function Result({ state }: { state: PenaltyState }) {
  const t = useTranslations("penalties");
  if (!state?.code) return null;
  const key = `msg_${state.code}`;
  const text = t.has(key as never) ? t(key as never, { count: state.count ?? 0, amount: state.amount ?? 0 } as never) : t("msg_ERROR");
  return <p role={state.ok ? "status" : "alert"} className={`text-sm font-medium ${state.ok ? "text-emerald-700" : "text-destructive"}`}>{state.row ? `${t("rowNumber", { row: state.row })} ` : ""}{text}</p>;
}

export function UploadSheetForm() {
  const t = useTranslations("penalties");
  const [state, action, pending] = useActionState(uploadPolicySheetAction, null);
  return (
    <form action={action} className="space-y-2">
      <Label htmlFor="sheet">{t("uploadSheet")}</Label>
      <Input id="sheet" name="sheet" type="file" accept=".xlsx" required />
      <p className="text-xs text-muted-foreground">{t("uploadSheetHint")}</p>
      <Button type="submit" size="sm" disabled={pending}><Upload className="h-4 w-4" />{pending ? t("saving") : t("uploadSheetButton")}</Button>
      <Result state={state} />
    </form>
  );
}

export function UploadFileForm() {
  const t = useTranslations("penalties");
  const [state, action, pending] = useActionState(uploadPolicyFileAction, null);
  return (
    <form action={action} className="space-y-2">
      <Label htmlFor="policyFile">{t("uploadFile")}</Label>
      <Input id="policyFile" name="policyFile" type="file" accept="application/pdf,image/*" required />
      <p className="text-xs text-muted-foreground">{t("uploadFileHint")}</p>
      <Button type="submit" size="sm" variant="outline" disabled={pending}><Upload className="h-4 w-4" />{pending ? t("saving") : t("uploadFileButton")}</Button>
      <Result state={state} />
    </form>
  );
}

export function PolicyItemForm({ item }: { item?: { id: string; category: string; title: string; steps: number[] } }) {
  const t = useTranslations("penalties");
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(savePolicyItemAction, null);
  if (!open) {
    return item
      ? <button type="button" onClick={() => setOpen(true)} aria-label={`${t("edit")} ${item.title}`} className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"><Pencil className="h-4 w-4" /></button>
      : <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("addItem")}</Button>;
  }
  return (
    <form action={action} className="w-full basis-full space-y-3 rounded-xl border border-border bg-muted/30 p-4">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <div><Label>{t("category")}</Label><Input name="category" defaultValue={item?.category} maxLength={60} /></div>
        <div><Label>{t("violation")}</Label><Input name="title" defaultValue={item?.title} required maxLength={160} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <Label>{t(`time${i + 1}` as never)}</Label>
            <select name="step" defaultValue={item?.steps[i] === undefined ? (i === 0 ? "0" : "") : String(item.steps[i])} className={field}>
              {i > 0 && <option value="">{t("sameAsBefore")}</option>}
              {STEPS.map((s) => <option key={s} value={s}>{t(`days_${s.replace(".", "_")}` as never)}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2"><Button type="submit" size="sm" disabled={pending}>{t("save")}</Button><Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>{t("close")}</Button><Result state={state} /></div>
    </form>
  );
}

export function NewCaseForm({ employees, items, today }: { employees: Array<{ id: string; name: string }>; items: Array<{ id: string; title: string }>; today: string }) {
  const t = useTranslations("penalties");
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(newPenaltyAction, null);
  if (!open) return <Button type="button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t("newCase")}</Button>;
  return (
    <form action={action} className="w-full space-y-3 rounded-2xl border border-border bg-card p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="employeeId">{t("employee")}</Label><select id="employeeId" name="employeeId" required className={field}><option value="">—</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
        <div><Label htmlFor="date">{t("violationDate")}</Label><Input id="date" name="date" type="date" defaultValue={today} max={today} required dir="ltr" /></div>
      </div>
      <div><Label htmlFor="policyItemId">{t("violation")}</Label><select id="policyItemId" name="policyItemId" required className={field}><option value="">—</option>{items.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</select></div>
      <div><Label htmlFor="details">{t("details")}</Label><Textarea id="details" name="details" rows={2} maxLength={1000} /></div>
      <p className="text-xs text-muted-foreground">{t("newCaseHint")}</p>
      <div className="flex items-center gap-2"><Button type="submit" disabled={pending}>{t("sendCase")}</Button><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t("close")}</Button><Result state={state} /></div>
    </form>
  );
}

export function DecideCaseForm({ id, needsStatement }: { id: string; needsStatement: boolean }) {
  const t = useTranslations("penalties");
  const [state, action, pending] = useActionState(decidePenaltyAction, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {needsStatement && <Textarea name="statement" rows={2} maxLength={2000} placeholder={t("statementPlaceholder")} aria-label={t("statementPlaceholder")} />}
      <Input name="notes" maxLength={1000} placeholder={t("notesPlaceholder")} aria-label={t("notesPlaceholder")} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" name="decision" value="approve" disabled={pending} className="bg-emerald-700 text-white hover:bg-emerald-800"><Check className="h-4 w-4" />{t("approve")}</Button>
        <Button type="submit" size="sm" name="decision" value="reject" variant="outline" disabled={pending} className="border-destructive/40 text-destructive"><X className="h-4 w-4" />{t("reject")}</Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function DeductForm({ id, runs }: { id: string; runs: Array<{ id: string; label: string }> }) {
  const t = useTranslations("penalties");
  const [state, action, pending] = useActionState(deductPenaltyAction, null);
  if (runs.length === 0) return <p className="text-xs text-amber-800">{t("noOpenRun")}</p>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="runId" aria-label={t("payrollRun")} className="h-9 rounded-md border border-input bg-background px-2 text-sm">{runs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{t("deduct")}</Button>
      <Result state={state} />
    </form>
  );
}
