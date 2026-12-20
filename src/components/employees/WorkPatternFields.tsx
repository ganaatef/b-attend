"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WeekdayPicker } from "@/components/forms/WeekdayPicker";

/**
 * Daily working hours and weekly days off of one employee. Empty hours and
 * "Follow the shift policy" keep the policy's values. Field names are read by
 * parseWorkPatternForm (src/lib/attendance/work-pattern-form.ts).
 */
export function WorkPatternFields({
  idPrefix,
  dailyWorkMinutes = null,
  weeklyDaysOff = null,
  policyDaysLabel,
}: {
  idPrefix: string;
  dailyWorkMinutes?: number | null;
  weeklyDaysOff?: string | null;
  /** The shift policy's days off as text, shown next to "Follow the shift policy". */
  policyDaysLabel?: string;
}) {
  const t = useTranslations("workRules");
  const [custom, setCustom] = useState(weeklyDaysOff !== null);
  const [days, setDays] = useState(weeklyDaysOff ?? "FRIDAY");
  const hours = dailyWorkMinutes === null ? "" : String(Math.floor(dailyWorkMinutes / 60));
  const minutes = dailyWorkMinutes === null ? "" : String(dailyWorkMinutes % 60);

  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor={`${idPrefix}-hours`}>{t("dailyHoursLabel")}</Label>
        <div className="mt-1 flex items-center gap-2">
          <Input id={`${idPrefix}-hours`} name="dailyWorkHours" type="number" min={0} max={16} inputMode="numeric" defaultValue={hours} placeholder="8" className="w-20" aria-describedby={`${idPrefix}-hours-hint`} />
          <span className="text-xs text-muted-foreground">{t("hoursUnit")}</span>
          <Input name="dailyWorkExtraMinutes" type="number" min={0} max={59} step={5} inputMode="numeric" defaultValue={minutes} placeholder="0" className="w-20" aria-label={t("minutesUnit")} />
          <span className="text-xs text-muted-foreground">{t("minutesUnit")}</span>
        </div>
        <p id={`${idPrefix}-hours-hint`} className="mt-1 text-xs text-muted-foreground">{t("dailyHoursHint")}</p>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-foreground">{t("daysOffLabel")}</legend>
        <input type="hidden" name="weeklyDaysOffMode" value={custom ? "CUSTOM" : "POLICY"} />
        <div className="mt-1 flex flex-wrap gap-2" role="radiogroup">
          <button type="button" role="radio" aria-checked={!custom} onClick={() => setCustom(false)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${!custom ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>
            {t("followPolicy")}{policyDaysLabel ? ` (${policyDaysLabel})` : ""}
          </button>
          <button type="button" role="radio" aria-checked={custom} onClick={() => setCustom(true)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${custom ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>
            {t("ownDaysOff")}
          </button>
        </div>
        {custom ? (
          <div className="mt-2">
            <WeekdayPicker name="weeklyDaysOff" value={days} onChange={setDays} idPrefix={`${idPrefix}-days`} />
            <p className="mt-1 text-xs text-muted-foreground">{days === "" ? t("noFixedDayOff") : t("ownDaysOffHint")}</p>
          </div>
        ) : (
          <input type="hidden" name="weeklyDaysOff" value="" />
        )}
      </fieldset>
    </div>
  );
}
