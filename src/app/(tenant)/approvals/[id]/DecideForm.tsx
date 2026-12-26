"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { decideRequestAction } from "../actions";
import { Check, X, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ServerError } from "@/components/forms/ServerError";

type OvertimeDecideProps = { maxMinutes: number; defaultMinutes: number; sendsToHr: boolean; override: boolean };

export function DecideForm({ requestId, requireRejectReason = false, overtime, worked, invalidClockFix = false, approvalBlocked = false }: { approvalBlocked?: boolean; invalidClockFix?: boolean; worked?: string | null; requestId: string; requireRejectReason?: boolean; overtime?: OvertimeDecideProps }) {
  const t = useTranslations("approvals");
  const [state, formAction, pending] = useActionState(decideRequestAction, { ok: false });
  const [notes, setNotes] = useState("");
  const [missingReason, setMissingReason] = useState(false);
  const [minutes, setMinutes] = useState(overtime ? String(overtime.defaultMinutes) : "");
  const minutesValue = Number(minutes);
  const minutesInvalid = Boolean(overtime) && (!Number.isInteger(minutesValue) || minutesValue < 1 || minutesValue > (overtime?.maxMinutes ?? 0));

  return (
    <form
      action={formAction}
      className="space-y-3"
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (requireRejectReason && submitter?.value === "REJECTED" && notes.trim().length < 3) {
          event.preventDefault();
          setMissingReason(true);
        }
        if (submitter?.value === "APPROVED" && (minutesInvalid || invalidClockFix || approvalBlocked)) event.preventDefault();
      }}
    >
      <input type="hidden" name="requestId" value={requestId} />
      {worked && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><input type="hidden" name="workedConfirmed" value="true" />{t("workedDays", { days: worked })} {t("workedBody")}</p>}
      {overtime ? (
        <div>
          <Label htmlFor="approvedMinutes">{t("otEditMinutes")}</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="icon" aria-label="-15" onClick={() => setMinutes(String(Math.max(1, (Number(minutes) || 0) - 15)))}>−</Button>
            <Input
              id="approvedMinutes"
              name="approvedMinutes"
              inputMode="numeric"
              className="w-28 text-center text-lg font-bold"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value.replace(/[^0-9]/g, ""))}
              aria-invalid={minutesInvalid || undefined}
            />
            <Button type="button" variant="outline" size="icon" aria-label="+15" onClick={() => setMinutes(String(Math.min(overtime.maxMinutes, (Number(minutes) || 0) + 15)))}>+</Button>
            <span className="text-sm text-muted-foreground">{t("otMinutesUnit")}</span>
          </div>
          <p className={`mt-1 text-xs ${minutesInvalid ? "text-destructive" : "text-muted-foreground"}`}>{t("otEditMinutesHint", { max: overtime.maxMinutes })}</p>
          {overtime.sendsToHr ? <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">{t("otSendsToHr")}</p> : null}
          {overtime.override ? <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t("otOverrideHint")}</p> : null}
        </div>
      ) : null}
      <div>
        <Label htmlFor="managerNotes">{requireRejectReason ? t("otNotesLabel") : t("notesOptional")}</Label>
        <Textarea
          id="managerNotes"
          name="managerNotes"
          rows={3}
          value={notes}
          onChange={(event) => { setNotes(event.target.value); setMissingReason(false); }}
          placeholder={t("notesPlaceholder")}
          aria-invalid={missingReason || undefined}
        />
        {missingReason ? <p className="mt-1 text-xs text-destructive">{t("otReasonRequired")}</p> : null}
      </div>
      {state.error && <p className="text-xs text-destructive">{state.errorCode && t.has(`fail_${state.errorCode}` as never) ? t(`fail_${state.errorCode}` as never) : <ServerError message={state.error} />}</p>}
      {state.ok && <p className="text-xs text-brand-success">{t("decisionRecorded")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="APPROVED" disabled={pending || minutesInvalid || invalidClockFix || approvalBlocked} className="bg-brand-success hover:bg-brand-success/90">
          {pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="me-1.5 h-3.5 w-3.5" />} {overtime?.sendsToHr ? t("otApproveAndSend") : worked ? t("workedConfirm") : t("approve")}
        </Button>
        <Button type="submit" name="decision" value="REJECTED" variant="destructive" disabled={pending}>
          {pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <X className="me-1.5 h-3.5 w-3.5" />} {t("reject")}
        </Button>
      </div>
    </form>
  );
}
