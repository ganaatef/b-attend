"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StatutoryConfig } from "@/lib/hr/statutory-config";
import { saveStatutoryConfigAction, type StatutoryFormState } from "./actions";

const pct = (r: number) => String(Math.round(r * 10000) / 100);

function BorneBy({ name, value }: { name: string; value: string }) {
  const t = useTranslations("payrollStatutory");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{t("borneBy")}</Label>
      <select id={name} name={name} defaultValue={value} className="flex h-9 w-full rounded-lg border border-input bg-card px-3 text-sm">
        <option value="EMPLOYEE">{t("borneByEmployee")}</option>
        <option value="COMPANY">{t("borneByCompany")}</option>
      </select>
    </div>
  );
}

function Section({ title, hint, name, enabled, children }: { title: string; hint: string; name: string; enabled: boolean; children: React.ReactNode }) {
  return (
    <Card className="border-border p-4">
      <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <input type="checkbox" name={name} defaultChecked={enabled} className="h-4 w-4" /> {title}
      </label>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export function StatutoryForm({ config, profiles, enrolled }: { config: StatutoryConfig; profiles: number; enrolled: number }) {
  const t = useTranslations("payrollStatutory");
  const [state, action, pending] = useActionState<StatutoryFormState | null, FormData>(saveStatutoryConfigAction, null);
  return (
    <form action={action} className="space-y-4">
      <Section title={t("insuranceTitle")} hint={t("insuranceHint")} name="insuranceEnabled" enabled={config.insurance.enabled}>
        <div className="space-y-1.5">
          <Label htmlFor="insuranceEmployeeRate">{t("employeeRate")}</Label>
          <Input id="insuranceEmployeeRate" name="insuranceEmployeeRate" inputMode="decimal" defaultValue={pct(config.insurance.employeeRate)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="insuranceEmployerRate">{t("employerRate")}</Label>
          <Input id="insuranceEmployerRate" name="insuranceEmployerRate" inputMode="decimal" defaultValue={pct(config.insurance.employerRate)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="insuranceMinWage">{t("minWage")}</Label>
          <Input id="insuranceMinWage" name="insuranceMinWage" inputMode="numeric" defaultValue={config.insurance.minWage} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="insuranceMaxWage">{t("maxWage")}</Label>
          <Input id="insuranceMaxWage" name="insuranceMaxWage" inputMode="numeric" defaultValue={config.insurance.maxWage} />
        </div>
        <BorneBy name="insuranceBorneBy" value={config.insurance.borneBy} />
        <div className="flex items-end">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" name="enrollAll" className="h-4 w-4" /> {t("enrollAll", { enrolled, total: profiles })}
          </label>
        </div>
      </Section>

      <Section title={t("taxTitle")} hint={t("taxHint")} name="taxEnabled" enabled={config.tax.enabled}>
        <div className="space-y-1.5">
          <Label htmlFor="taxExemption">{t("taxExemption")}</Label>
          <Input id="taxExemption" name="taxExemption" inputMode="numeric" defaultValue={config.tax.annualPersonalExemption} />
        </div>
        <BorneBy name="taxBorneBy" value={config.tax.borneBy} />
      </Section>

      <Section title={t("martyrsTitle")} hint={t("martyrsHint")} name="martyrsEnabled" enabled={config.martyrs.enabled}>
        <div className="space-y-1.5">
          <Label htmlFor="martyrsRate">{t("martyrsRate")}</Label>
          <Input id="martyrsRate" name="martyrsRate" inputMode="decimal" defaultValue={pct(config.martyrs.rate)} />
        </div>
        <BorneBy name="martyrsBorneBy" value={config.martyrs.borneBy} />
      </Section>

      <Card className="border-amber-200 bg-amber-50/50 p-4">
        <label className="flex items-start gap-2 text-sm text-foreground">
          <input type="checkbox" name="confirm" defaultChecked={!!config.confirmedAt} className="mt-0.5 h-4 w-4" />
          <span>{t("confirm")}</span>
        </label>
        {config.confirmedAt && (
          <p className="mt-1 text-xs text-muted-foreground">{t("confirmedBy", { name: config.confirmedByName ?? "—", date: config.confirmedAt.slice(0, 10) })}</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">{t("notConfirmedNote")}</p>
      </Card>

      {state && !state.ok && <p className="text-sm text-destructive">{t(`error_${state.error ?? "FAILED"}`)}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}{state.enrolled ? ` ${t("enrolledNow", { count: state.enrolled })}` : ""}</p>}
      <Button type="submit" disabled={pending}>{t("save")}</Button>
    </form>
  );
}
