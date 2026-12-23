"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Pencil, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  addEgyptHolidays2027Action,
  createHolidayAction,
  deleteHolidayAction,
  followOfficialHolidayAction,
  updateHolidayAction,
  type WorkRulesActionState,
} from "./actions";

function errorText(t: ReturnType<typeof useTranslations>, state: WorkRulesActionState) {
  if (state.ok || (!state.error && !state.errorCode)) return null;
  if (state.errorCode === "DUPLICATE_DATE") return t("holidayDuplicate");
  if (state.errorCode === "INVALID") return t("holidayInvalid");
  return t("genericError");
}

function HolidayFields({ idPrefix, defaults }: { idPrefix: string; defaults?: { date: string; name: string; nameAr: string | null; paid: boolean } }) {
  const t = useTranslations("workRules");
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <div>
        <Label htmlFor={`${idPrefix}-date`}>{t("holidayDate")}</Label>
        <Input id={`${idPrefix}-date`} name="date" type="date" required defaultValue={defaults?.date} dir="ltr" />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-name`}>{t("holidayNameEn")}</Label>
        <Input id={`${idPrefix}-name`} name="name" required minLength={2} defaultValue={defaults?.name} dir="ltr" />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-nameAr`}>{t("holidayNameAr")}</Label>
        <Input id={`${idPrefix}-nameAr`} name="nameAr" defaultValue={defaults?.nameAr ?? ""} dir="rtl" />
      </div>
      <label htmlFor={`${idPrefix}-paid`} className="flex items-end gap-2 pb-2 text-sm text-foreground">
        <Checkbox id={`${idPrefix}-paid`} name="paid" value="true" defaultChecked={defaults?.paid ?? true} />
        {t("holidayPaid")}
      </label>
    </div>
  );
}

export function AddHolidayForm() {
  const t = useTranslations("workRules");
  const [state, action, pending] = useActionState(createHolidayAction, { ok: false });
  return (
    <form action={action} className="space-y-3">
      <HolidayFields idPrefix="new-holiday" />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />}{t("addHoliday")}</Button>
        {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("holidaySaved")}</p>}
        {errorText(t, state) && <p className="text-xs text-destructive">{errorText(t, state)}</p>}
      </div>
    </form>
  );
}

export function EditHolidayForm({ holiday }: { holiday: { id: string; date: string; name: string; nameAr: string | null; paid: boolean; estimated: boolean; customized: boolean } }) {
  const t = useTranslations("workRules");
  const [state, action, pending] = useActionState(updateHolidayAction.bind(null, holiday.id), { ok: false });
  const [deleting, startDelete] = useTransition();
  const [followError, setFollowError] = useState<string | null>(null);
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
        <Pencil className="h-3.5 w-3.5" /> {holiday.estimated ? t("reviewHoliday") : t("editHoliday")}
      </summary>
      <form action={action} className="mt-3 space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3">
        <HolidayFields idPrefix={`holiday-${holiday.id}`} defaults={holiday} />
        {holiday.estimated && <p className="text-xs text-amber-700 dark:text-amber-300">{t("confirmOnSave")}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />}{holiday.estimated ? t("confirmHoliday") : t("saveHoliday")}</Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-destructive"
            disabled={deleting}
            onClick={() => {
              if (!window.confirm(t("deleteHolidayConfirm"))) return;
              startDelete(async () => { await deleteHolidayAction(holiday.id); });
            }}
          >
            <Trash2 className="me-1 h-3.5 w-3.5" /> {t("deleteHoliday")}
          </Button>
          {holiday.customized && (
            <Button type="button" size="sm" variant="outline" disabled={deleting} onClick={() => startDelete(async () => { setFollowError(errorText(t, await followOfficialHolidayAction(holiday.id))); })}>{t("followOfficial")}</Button>
          )}
          {followError && <p role="alert" className="text-xs text-destructive">{followError}</p>}
          {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("holidaySaved")}</p>}
          {errorText(t, state) && <p className="text-xs text-destructive">{errorText(t, state)}</p>}
        </div>
      </form>
    </details>
  );
}

export function EgyptPresetButton() {
  const t = useTranslations("workRules");
  const [state, action, pending] = useActionState(addEgyptHolidays2027Action, { ok: false });
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="me-1.5 h-3.5 w-3.5" />}
        {t("addEgypt2027")}
      </Button>
      {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("presetAdded", { added: state.added ?? 0, skipped: state.skipped ?? 0 })}</p>}
      {!state.ok && state.error && <p className="text-xs text-destructive">{t("genericError")}</p>}
    </form>
  );
}
