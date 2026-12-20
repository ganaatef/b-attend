"use client";

import { useActionState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, Plane, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cancelMissionAction, decideMissionAction, requestMissionAction, type MissionActionState } from "./actions";

const ERROR_KEYS: Record<string, string> = {
  INVALID: "errorInvalid",
  INVALID_DATE: "errorInvalid",
  END_BEFORE_START: "errorEndBeforeStart",
  MISSION_TOO_LONG: "errorTooLong",
  MISSION_TOO_OLD: "errorTooOld",
  MISSION_TOO_FAR_AHEAD: "errorTooFarAhead",
  OVERLAPPING_MISSION: "errorOverlap",
  NO_EMPLOYEE: "errorNoEmployee",
  FORBIDDEN: "errorForbidden",
  OWN_REQUEST: "errorOwnRequest",
  NOT_PENDING: "errorNotPending",
  NOT_CANCELLABLE: "errorNotCancellable",
};

function useErrorText() {
  const t = useTranslations("missions");
  return (state: MissionActionState) => {
    if (state.ok || (!state.error && !state.errorCode)) return null;
    return t((state.errorCode && ERROR_KEYS[state.errorCode]) || "errorGeneric");
  };
}

/** `today` is the tenant's calendar date ("YYYY-MM-DD"). */
export function MissionRequestForm({ today }: { today: string }) {
  const t = useTranslations("missions");
  const errorText = useErrorText();
  const [state, action, pending] = useActionState(requestMissionAction, { ok: false });
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="mission-date">{t("startDate")}</Label><Input id="mission-date" name="date" type="date" required defaultValue={today} dir="ltr" /></div>
        <div><Label htmlFor="mission-end">{t("endDate")}</Label><Input id="mission-end" name="endDate" type="date" dir="ltr" /><p className="mt-1 text-xs text-muted-foreground">{t("endDateHint")}</p></div>
      </div>
      <div><Label htmlFor="mission-location">{t("location")}</Label><Input id="mission-location" name="location" maxLength={200} placeholder={t("locationPlaceholder")} /></div>
      <div><Label htmlFor="mission-reason">{t("reason")}</Label><Textarea id="mission-reason" name="reason" rows={3} required minLength={3} maxLength={500} placeholder={t("reasonPlaceholder")} /></div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <Plane className="me-1.5 h-3.5 w-3.5" />}{t("submit")}</Button>
        {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("submitted")}</p>}
        {errorText(state) && <p className="text-xs text-destructive">{errorText(state)}</p>}
      </div>
    </form>
  );
}

export function DecideMissionForm({ missionId }: { missionId: string }) {
  const t = useTranslations("missions");
  const errorText = useErrorText();
  const [state, action, pending] = useActionState(decideMissionAction.bind(null, missionId), { ok: false });
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <Input name="notes" maxLength={500} placeholder={t("notesPlaceholder")} className="h-8 w-48 text-xs" aria-label={t("notesPlaceholder")} />
      <Button type="submit" name="decision" value="APPROVED" size="sm" disabled={pending} className="h-8 bg-brand-success text-white hover:bg-brand-success/90">
        <Check className="me-1 h-3.5 w-3.5" /> {t("approve")}
      </Button>
      <Button type="submit" name="decision" value="REJECTED" size="sm" variant="outline" disabled={pending} className="h-8 text-destructive">
        <X className="me-1 h-3.5 w-3.5" /> {t("reject")}
      </Button>
      {errorText(state) && <p className="w-full text-xs text-destructive">{errorText(state)}</p>}
    </form>
  );
}

export function CancelMissionButton({ missionId }: { missionId: string }) {
  const t = useTranslations("missions");
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="h-7 text-xs text-muted-foreground"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(t("cancelConfirm"))) return;
        start(async () => { await cancelMissionAction(missionId); });
      }}
    >
      {t("cancel")}
    </Button>
  );
}
