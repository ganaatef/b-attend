"use client";

import { useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateAbsenceRulesAction, updateDeviceLockAction, updatePayrollCloseDayAction, updateWorkPayRulesAction } from "./actions";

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
  overtimeRequestMode: "OFF" | "AUTO" | "MANUAL";
  overtimeApproverLevel: "DEPARTMENT" | "BRANCH" | "HR";
  overtimeApprovalSteps: 1 | 2;
  /** ISO instant requests were turned on, or null. */
  overtimeRequestsFrom: string | null;
  /** The company's IANA zone, for showing the start instant. */
  timeZone: string;
}

function PillChoice<T extends string>({ name, value, options, onChange, disabled }: {
  name: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
      <input type="hidden" name={name} value={value} />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={`rounded-xl border px-3 py-2.5 text-start transition-colors disabled:opacity-50 ${value === option.value ? "border-[#1e88e5] bg-[#1e88e5]/10 ring-1 ring-[#1e88e5]/40" : "border-border bg-card hover:bg-muted/60"}`}
        >
          <span className="block text-sm font-semibold text-foreground">{option.label}</span>
          {option.hint ? <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{option.hint}</span> : null}
        </button>
      ))}
    </div>
  );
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
            className="ba-pill" data-active={current === option}
          >
            {option === "NONE" ? t("compPay") : t("compDay")}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function CloseDayForm({ day }: { day: number }) {
  const t = useTranslations("workRules");
  const [state, action, pending] = useActionState(updatePayrollCloseDayAction, { ok: false });
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div>
        <Label htmlFor="payrollCloseDay">{t("closeDay")}</Label>
        <select key={day} id="payrollCloseDay" name="payrollCloseDay" defaultValue={day} className="mt-1 block h-10 min-w-[14rem] rounded-md border border-input bg-card px-3 text-sm">
          <option value={0}>{t("closeDayLast")}</option>
          {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{t("closeDayN", { day: d })}</option>)}
        </select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>{t("deviceLockSave")}</Button>
      {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("payRulesSaved")}</p>}
    </form>
  );
}

export function AbsenceRulesForm({ on, restDaysPerWeek }: { on: boolean; restDaysPerWeek: number }) {
  const t = useTranslations("workRules");
  const [auto, setAuto] = useState(on);
  const [state, action, pending] = useActionState(updateAbsenceRulesAction, { ok: false });
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="autoAbsence" value={auto ? "true" : "false"} />
      <label className="flex items-center justify-between gap-3 text-sm">
        <span><span className="block font-medium text-foreground">{t("autoAbsence")}</span><span className="block text-xs text-muted-foreground">{t("autoAbsenceHint")}</span></span>
        <Switch checked={auto} onCheckedChange={setAuto} aria-label={t("autoAbsence")} />
      </label>
      <div>
        <Label htmlFor="restDaysPerWeek">{t("restDaysPerWeek")}</Label>
        <select key={restDaysPerWeek} id="restDaysPerWeek" name="restDaysPerWeek" defaultValue={restDaysPerWeek} className="mt-1 block h-10 min-w-[14rem] rounded-md border border-input bg-card px-3 text-sm">
          <option value={1}>{t("restDays1")}</option>
          <option value={2}>{t("restDays2")}</option>
        </select>
        <p className="mt-1 text-xs text-muted-foreground">{t("restDaysPerWeekHint")}</p>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{t("deviceLockSave")}</Button>
        {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("payRulesSaved")}</p>}
      </div>
    </form>
  );
}

export function DeviceLockForm({ mode }: { mode: string }) {
  const t = useTranslations("workRules");
  const [value, setValue] = useState(mode);
  const [state, action, pending] = useActionState(updateDeviceLockAction, { ok: false });
  return (
    <form action={action} className="space-y-3">
      <PillChoice name="deviceLockMode" value={value} onChange={setValue} options={["ON", "STRICT", "OFF"].map((v) => ({ value: v, label: t(`deviceLock_${v}` as never), hint: t(`deviceLock_${v}_hint` as never) }))} />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{t("deviceLockSave")}</Button>
        {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("payRulesSaved")}</p>}
      </div>
    </form>
  );
}

export function PayRulesForm({ values }: { values: PayRulesValues }) {
  const t = useTranslations("workRules");
  const locale = useLocale();
  const [state, action, pending] = useActionState(updateWorkPayRulesAction, { ok: false });
  const [overtimeOn, setOvertimeOn] = useState(values.overtimeEnabled);
  const [approval, setApproval] = useState(values.requireApprovalOvertime);
  const [requestMode, setRequestMode] = useState(values.overtimeRequestMode);
  const [approverLevel, setApproverLevel] = useState(values.overtimeApproverLevel);
  const [steps, setSteps] = useState<"1" | "2">(values.overtimeApprovalSteps === 2 ? "2" : "1");
  const stepsValue = approverLevel === "HR" ? "1" : steps;
  const requestsOn = overtimeOn && approval && requestMode !== "OFF";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="overtimeApprovalSteps" value={stepsValue} />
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
        {overtimeOn && approval ? (
          <div className="space-y-4 rounded-2xl border border-border/70 bg-muted/20 p-4">
            <div>
              <p className="mb-2 text-sm font-semibold text-foreground">{t("otRequestMode")}</p>
              <PillChoice
                name="overtimeRequestMode"
                value={requestMode}
                onChange={setRequestMode}
                options={[
                  { value: "OFF", label: t("otModeOff"), hint: t("otModeOffHint") },
                  { value: "AUTO", label: t("otModeAuto"), hint: t("otModeAutoHint") },
                  { value: "MANUAL", label: t("otModeManual"), hint: t("otModeManualHint") },
                ]}
              />
            </div>
            {requestMode !== "OFF" ? (
              <div>
                <p className="mb-2 text-sm font-semibold text-foreground">{t("otApprover")}</p>
                <PillChoice
                  name="overtimeApproverLevel"
                  value={approverLevel}
                  onChange={setApproverLevel}
                  options={[
                    { value: "DEPARTMENT", label: t("otApproverDepartment"), hint: t("otApproverDepartmentHint") },
                    { value: "BRANCH", label: t("otApproverBranch"), hint: t("otApproverBranchHint") },
                    { value: "HR", label: t("otApproverHr"), hint: t("otApproverHrHint") },
                  ]}
                />
                {approverLevel !== "HR" ? (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-semibold text-foreground">{t("otSteps")}</p>
                    <PillChoice
                      name="overtimeApprovalStepsChoice"
                      value={steps}
                      onChange={setSteps}
                      options={[
                        { value: "1", label: t("otStepsOne"), hint: t("otStepsOneHint") },
                        { value: "2", label: t("otStepsTwo"), hint: t("otStepsTwoHint") },
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            ) : (
              <input type="hidden" name="overtimeApproverLevel" value={approverLevel} />
            )}
            <p className="rounded-xl border border-[#1e88e5]/25 bg-[#1e88e5]/5 p-3 text-xs leading-relaxed text-[#0b4f94]">
              {requestsOn
                ? values.overtimeRequestsFrom && values.overtimeRequestMode !== "OFF"
                  ? t("otRequestsSince", { date: new Date(values.overtimeRequestsFrom).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: values.timeZone }) })
                  : t("otRequestsFromNow")
                : t("otRequestsOffNote")}
            </p>
          </div>
        ) : (
          <>
            <input type="hidden" name="overtimeRequestMode" value={requestMode} />
            <input type="hidden" name="overtimeApproverLevel" value={approverLevel} />
          </>
        )}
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
