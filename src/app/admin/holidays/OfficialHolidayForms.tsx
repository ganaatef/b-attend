"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addEgyptYearAction, addOfficialHolidayAction, removeOfficialHolidayAction, updateOfficialHolidayAction, type OfficialHolidayState } from "./actions";

type Holiday = { id: string; date: string; name: string; nameAr: string; estimated: boolean };

function Result({ state }: { state: OfficialHolidayState }) {
  const t = useTranslations("officialHolidays");
  if (!state.code) return null;
  return <p role={state.ok ? "status" : "alert"} className={state.ok ? "text-sm font-medium text-brand-success" : "text-sm text-destructive"}>{t(`result_${state.code}`, { count: state.count ?? 0 })}</p>;
}

function Fields({ id, holiday, year }: { id: string; holiday?: Holiday; year?: number }) {
  const t = useTranslations("officialHolidays");
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div><Label htmlFor={`${id}-date`}>{t("date")}</Label><Input id={`${id}-date`} name="date" type="date" required defaultValue={holiday?.date} min={year ? `${year}-01-01` : undefined} max={year ? `${year}-12-31` : undefined} dir="ltr" className="mt-1" /></div>
      <div><Label htmlFor={`${id}-ar`}>{t("nameAr")}</Label><Input id={`${id}-ar`} name="nameAr" required minLength={2} maxLength={120} defaultValue={holiday?.nameAr} dir="rtl" className="mt-1" /></div>
      <div><Label htmlFor={`${id}-en`}>{t("nameEn")}</Label><Input id={`${id}-en`} name="name" maxLength={120} defaultValue={holiday?.name} dir="ltr" className="mt-1" /></div>
      <label className="flex items-center gap-2 text-sm sm:col-span-3"><Checkbox name="estimated" value="true" defaultChecked={holiday?.estimated ?? false} /> {t("estimatedLabel")}</label>
    </div>
  );
}

export function AddOfficialHoliday({ year }: { year: number }) {
  const t = useTranslations("officialHolidays");
  const [state, action, pending] = useActionState(addOfficialHolidayAction, { ok: false });
  return (
    <form action={action} className="space-y-3">
      <Fields id="new" year={year} />
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={pending}>{pending ? t("saving") : t("add")}</Button><Result state={state} /></div>
    </form>
  );
}

export function EgyptYearButton({ year }: { year: number }) {
  const t = useTranslations("officialHolidays");
  const [state, setState] = useState<OfficialHolidayState>({ ok: false });
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" disabled={pending} onClick={() => start(async () => setState(await addEgyptYearAction(year)))}>{pending ? t("saving") : t("addEgypt", { year: String(year) })}</Button>
      <Result state={state} />
      {year !== 2027 && <p className="w-full text-xs text-muted-foreground">{t("lunarHint")}</p>}
    </div>
  );
}

export function EditOfficialHoliday({ holiday, past }: { holiday: Holiday; past: boolean }) {
  const t = useTranslations("officialHolidays");
  const [state, action, pending] = useActionState(updateOfficialHolidayAction.bind(null, holiday.id), { ok: false });
  const [announce, setAnnounce] = useState(true);
  const [removing, start] = useTransition();
  return (
    <details className="mt-1">
      <summary className="inline-flex cursor-pointer rounded-md py-1 text-sm font-semibold text-[#0b5cab] hover:underline">{t("change")}</summary>
      <form action={action} className="mt-2 space-y-3 rounded-xl border border-border bg-muted/20 p-3">
        <Fields id={holiday.id} holiday={holiday} />
        <label className="flex items-center gap-2 text-sm"><Checkbox name="announce" value="true" checked={announce} onCheckedChange={(v) => setAnnounce(v === true)} /> {t("announce")}</label>
        {past && <p className="text-sm text-amber-800 dark:text-amber-200">{t("pastWarning")}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={pending || removing}>{pending ? t("saving") : t("saveAll")}</Button>
          <Button type="button" variant="ghost" className="text-destructive" disabled={pending || removing} onClick={() => { if (window.confirm(t("removeConfirm"))) start(async () => { await removeOfficialHolidayAction(holiday.id, announce); }); }}>{t("remove")}</Button>
          <Result state={state} />
        </div>
      </form>
    </details>
  );
}
