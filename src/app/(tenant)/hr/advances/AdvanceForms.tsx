"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ServerError } from "@/components/forms/ServerError";
import {
  approveSalaryAdvanceAction,
  cancelSalaryAdvanceAction,
  recordSalaryAdvanceAction,
  rejectSalaryAdvanceAction,
  type AdvanceFormState,
} from "./actions";

const INITIAL: AdvanceFormState = { ok: false, error: "" };

/** Approve (with the payroll month to deduct in) or reject a pending advance. */
export function AdvanceDecisionForm({ advanceId, defaultMonth }: { advanceId: string; defaultMonth: string }) {
  const t = useTranslations("hrAdvances");
  const [approveState, approve, approving] = useActionState(approveSalaryAdvanceAction.bind(null, advanceId), INITIAL);
  const [rejectState, reject, rejecting] = useActionState(rejectSalaryAdvanceAction.bind(null, advanceId), INITIAL);
  const busy = approving || rejecting;

  if (approveState.ok) return <p className="text-xs text-brand-success">{t("approved")}</p>;
  if (rejectState.ok) return <p className="text-xs text-muted-foreground">{t("rejected")}</p>;

  return (
    <form className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <Label htmlFor={`month-${advanceId}`} className="text-xs">{t("deductMonth")}</Label>
        <Input id={`month-${advanceId}`} name="deductMonth" type="month" defaultValue={defaultMonth} required className="h-8 w-40 text-xs" />
      </div>
      <div className="min-w-[160px] flex-1 space-y-1">
        <Label htmlFor={`note-${advanceId}`} className="text-xs">{t("note")}</Label>
        <Input id={`note-${advanceId}`} name="decisionNote" maxLength={300} placeholder={t("notePlaceholder")} className="h-8 text-xs" />
      </div>
      <Button type="submit" size="sm" formAction={approve} disabled={busy} className="h-8 bg-brand-success text-white hover:bg-brand-success/90">
        {approving ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />} {t("approve")}
      </Button>
      <Button type="submit" size="sm" variant="outline" formAction={reject} formNoValidate disabled={busy} className="h-8 border-destructive/30 text-destructive hover:bg-destructive/5">
        {rejecting ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />} {t("reject")}
      </Button>
      {(approveState.error || rejectState.error) && (
        <p className="w-full text-xs text-destructive"><ServerError message={approveState.error || rejectState.error} /></p>
      )}
    </form>
  );
}

/** Cancel an approved advance before a payroll run deducts it. */
export function CancelAdvanceButton({ advanceId }: { advanceId: string }) {
  const t = useTranslations("hrAdvances");
  const [state, cancel, pending] = useActionState(cancelSalaryAdvanceAction.bind(null, advanceId), INITIAL);
  if (state.ok) return <p className="text-xs text-muted-foreground">{t("cancelled")}</p>;
  return (
    <form action={cancel} className="flex flex-col items-end gap-1">
      <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-7 text-xs">
        {pending && <Loader2 className="h-3 w-3 animate-spin" />} {t("cancelAdvance")}
      </Button>
      {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
    </form>
  );
}

/** HR records an advance already handed to an employee. */
export function RecordAdvanceForm({ employees, defaultMonth }: { employees: Array<{ id: string; label: string }>; defaultMonth: string }) {
  const t = useTranslations("hrAdvances");
  const [state, record, pending] = useActionState(recordSalaryAdvanceAction, INITIAL);

  return (
    <form action={record} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="advance-employee" className="text-xs">{t("employee")}</Label>
          <Select name="employeeId" required>
            <SelectTrigger id="advance-employee"><SelectValue placeholder={t("selectEmployee")} /></SelectTrigger>
            <SelectContent>
              {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="advance-amount" className="text-xs">{t("amount")}</Label>
          <Input id="advance-amount" name="amount" type="number" inputMode="numeric" min={1} step={1} required placeholder={t("amountPlaceholder")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="advance-month" className="text-xs">{t("deductMonth")}</Label>
          <Input id="advance-month" name="deductMonth" type="month" defaultValue={defaultMonth} required />
          <p className="text-xs text-muted-foreground">{t("deductMonthHint")}</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="advance-reason" className="text-xs">{t("reason")}</Label>
          <Input id="advance-reason" name="reason" maxLength={500} placeholder={t("reasonPlaceholder")} />
        </div>
      </div>
      {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
      {state.ok && <p className="text-xs text-brand-success">{t("recorded")}</p>}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("recording")}</> : t("record")}
      </Button>
    </form>
  );
}
