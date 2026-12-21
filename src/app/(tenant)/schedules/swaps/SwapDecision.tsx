"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { decideShiftSwapAction } from "./actions";

export function SwapDecision({ swapId }: { swapId: string }) {
  const t = useTranslations("shiftSwaps");
  const [state, action, pending] = useActionState(decideShiftSwapAction, { ok: false });
  const [notes, setNotes] = useState("");
  const [missing, setMissing] = useState(false);
  if (state.ok) return <p className="text-sm text-emerald-700">{t("decided")}</p>;
  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.value === "REJECT" && notes.trim().length < 3) { event.preventDefault(); setMissing(true); }
      }}
    >
      <input type="hidden" name="swapId" value={swapId} />
      <Textarea name="notes" rows={2} value={notes} onChange={(e) => { setNotes(e.target.value); setMissing(false); }} placeholder={t("notesPlaceholder")} />
      {missing ? <p className="text-xs text-destructive">{t("reasonRequired")}</p> : null}
      {state.errorCode ? <p className="text-xs text-destructive">{t(`error_${state.errorCode}`)}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" name="decision" value="APPROVE" disabled={pending} className="bg-brand-success hover:bg-brand-success/90">
          {pending ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Check className="me-1.5 h-4 w-4" />}{t("approve")}
        </Button>
        <Button type="submit" name="decision" value="REJECT" variant="destructive" disabled={pending}>
          <X className="me-1.5 h-4 w-4" />{t("reject")}
        </Button>
      </div>
    </form>
  );
}
