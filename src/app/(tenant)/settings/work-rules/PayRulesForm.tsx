"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateWorkPayRulesAction } from "./actions";

export interface PayRulesValues {
  overtimeEnabled: boolean;
  requireApprovalOvertime: boolean;
  overtimeMinMinutes: number;
  dayOvertimeRate: number;
  nightOvertimeRate: number;
  restDayWorkRate: number;
  restDayCompensation: "NONE" | "COMP_DAY";
  holidayWorkRate: number;
  holidayCompensation: "NONE" | "COMP_DAY";
}

function RateField({ id, name, label, hint, value, disabled }: { id: string; name: string; label: string; hint?: string; value: number; disabled?: boolean }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="mt-1 flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground" aria-hidden>×</span>
        <Input id={id} name={name} type="number" min={1} max={5} step={0.05} defaultValue={value} disabled={disabled} required className="w-24" dir="ltr" />
      </div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function CompensationField({ name, value, label }: { name: string; value: "NONE" | "COMP_DAY"; label: string }) {
  const t = useTranslations("workRules");
  const [current, setCurrent] = useState(value);
  return (
    <fieldset>
      <legend className="text-sm font-medium text-foreground">{label}</legend>
      <input type="hidden" name={name} value={current} />
      <div className="mt-1 flex flex-wrap gap-2" role="radiogroup">
        {(["NONE", "COMP_DAY"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={current === option}
            onClick={() => setCurrent(option)}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${current === option ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}
          >
            {option === "NONE" ? t("compPay") : t("compDay")}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function PayRulesForm({ values }: { values: PayRulesValues }) {
  const t = useTranslations("workRules");
  const [state, action, pending] = useActionState(updateWorkPayRulesAction, { ok: false });
  const [overtimeOn, setOvertimeOn] = useState(values.overtimeEnabled);
  const [approval, setApproval] = useState(values.requireApprovalOvertime);

  return (
    <form action={action} className="space-y-5">
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("overtimeSection")}</h3>
        <input type="hidden" name="overtimeEnabled" value={overtimeOn ? "true" : "false"} />
        <input type="hidden" name="requireApprovalOvertime" value={approval ? "true" : "false"} />
        <label className="flex items-center justify-between gap-3 text-sm">
          <span><span className="block font-medium text-foreground">{t("overtimeEnabled")}</span><span className="block text-xs text-muted-foreground">{t("overtimeEnabledHint")}</span></span>
          <Switch checked={overtimeOn} onCheckedChange={setOvertimeOn} aria-label={t("overtimeEnabled")} />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span><span className="block font-medium text-foreground">{t("overtimeApproval")}</span><span className="block text-xs text-muted-foreground">{t("overtimeApprovalHint")}</span></span>
          <Switch checked={approval} onCheckedChange={setApproval} aria-label={t("overtimeApproval")} disabled={!overtimeOn} />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="overtimeMinMinutes">{t("overtimeMin")}</Label>
            <div className="mt-1 flex items-center gap-1.5">
              <Input id="overtimeMinMinutes" name="overtimeMinMinutes" type="number" min={0} max={240} step={5} defaultValue={values.overtimeMinMinutes} required className="w-24" dir="ltr" />
              <span className="text-xs text-muted-foreground">{t("minutesUnit")}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{t("overtimeMinHint")}</p>
          </div>
          <RateField id="dayOvertimeRate" name="dayOvertimeRate" label={t("dayRate")} hint={t("dayRateHint")} value={values.dayOvertimeRate} />
          <RateField id="nightOvertimeRate" name="nightOvertimeRate" label={t("nightRate")} hint={t("nightRateHint")} value={values.nightOvertimeRate} />
        </div>
      </section>

      <section className="space-y-3 border-t border-border/60 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("restDayPaySection")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <CompensationField name="restDayCompensation" value={values.restDayCompensation} label={t("restDayComp")} />
          <RateField id="restDayWorkRate" name="restDayWorkRate" label={t("restDayRate")} value={values.restDayWorkRate} />
        </div>
      </section>

      <section className="space-y-3 border-t border-border/60 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("holidayPaySection")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <CompensationField name="holidayCompensation" value={values.holidayCompensation} label={t("holidayComp")} />
          <RateField id="holidayWorkRate" name="holidayWorkRate" label={t("holidayRate")} hint={t("holidayRateHint")} value={values.holidayWorkRate} />
        </div>
      </section>

      <p className="rounded-lg border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">{t("payRulesNote")}</p>

      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />}{t("savePayRules")}</Button>
        {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("payRulesSaved")}</p>}
        {!state.ok && (state.error || state.errorCode) && <p className="text-xs text-destructive">{state.errorCode === "INVALID_RULES" ? t("payRulesInvalid") : t("genericError")}</p>}
      </div>
    </form>
  );
}
