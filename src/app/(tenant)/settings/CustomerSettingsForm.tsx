"use client";

import { businessTypeLabelsEn, displayBusinessType } from "@/lib/locale-display";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { updateCustomerSettingsAction } from "./actions";
import type { CompanySettings } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ServerError } from "@/components/forms/ServerError";

export function CustomerSettingsForm({ settings }: { settings: CompanySettings | null }) {
  const t = useTranslations("settings");
  const locale = useLocale();
  const [state, formAction] = useActionState(updateCustomerSettingsAction, { ok: false });
  const { pending } = useFormStatus();
  const s = settings ?? ({} as any);
  const boolField = (key: string, fallback: boolean) => (settings as any)?.[key] ?? fallback;

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="industry">{t("industry")}</Label>
          <select
            id="industry"
            name="industry"
            defaultValue={(s.industry ?? "").toLowerCase()}
            className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3.5 text-base md:h-10 md:text-[15px]"
          >
            <option value="">—</option>
            {Object.keys(businessTypeLabelsEn).map((key) => (
              <option key={key} value={key}>{displayBusinessType(key, locale)}</option>
            ))}
            {s.industry && !(s.industry.toLowerCase() in businessTypeLabelsEn) ? (
              <option value={s.industry.toLowerCase()}>{s.industry}</option>
            ) : null}
          </select>
        </div>
        <div><Label htmlFor="timezone">{t("timezone")}</Label><Input id="timezone" name="timezone" defaultValue={s.timezone ?? "Africa/Cairo"} /></div>
        <div><Label htmlFor="currency">{t("currency")}</Label><Input id="currency" name="currency" defaultValue={s.currency ?? "EGP"} /></div>
        <div>
          <Label htmlFor="defaultLanguage">{t("defaultLanguage")}</Label>
          <Select name="defaultLanguage" defaultValue={s.defaultLanguage ?? "en"}>
            <SelectTrigger id="defaultLanguage"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="ar">Arabic</SelectItem></SelectContent>
          </Select>
        </div>
        <div><Label htmlFor="defaultGeofenceRadius">{t("geofenceRadius")}</Label><Input id="defaultGeofenceRadius" name="defaultGeofenceRadius" type="number" min={50} max={2000} defaultValue={s.defaultGeofenceRadius ?? 150} /></div>
        <div><Label htmlFor="defaultGraceMinutes">{t("graceMinutes")}</Label><Input id="defaultGraceMinutes" name="defaultGraceMinutes" type="number" min={0} max={120} defaultValue={s.defaultGraceMinutes ?? 10} /></div>
        <div><Label htmlFor="overtimeAfterHours">{t("overtimeAfterHours")}</Label><Input id="overtimeAfterHours" name="overtimeAfterHours" type="number" min={1} max={24} step={0.25} defaultValue={(s.defaultOvertimeThresholdMinutes ?? 480) / 60} /><p className="mt-0.5 text-xs text-muted-foreground">{t("overtimeAfterHoursHint")}</p></div>
        <div><Label htmlFor="maxShiftHours">{t("maxShiftHours")}</Label><Input id="maxShiftHours" name="maxShiftHours" type="number" min={8} max={24} defaultValue={(s.maxShiftMinutes ?? 960) / 60} /><p className="mt-0.5 text-xs text-muted-foreground">{t("maxShiftHoursHint")}</p></div>
        <div><Label htmlFor="trustReviewBelow">{t("trustReviewBelow")}</Label><Input id="trustReviewBelow" name="trustReviewBelow" type="number" min={1} max={100} defaultValue={s.trustReviewBelow ?? 75} /></div>
        <div><Label htmlFor="trustRejectBelow">{t("trustRejectBelow")}</Label><Input id="trustRejectBelow" name="trustRejectBelow" type="number" min={0} max={99} defaultValue={s.trustRejectBelow ?? 30} /></div>
        <div><Label htmlFor="biometricRetentionHours">{t("biometricRetentionHours")}</Label><Input id="biometricRetentionHours" name="biometricRetentionHours" type="number" min={1} max={168} defaultValue={s.biometricRetentionHours ?? 24} /></div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { key: "enableMobileClock", label: t("enableMobileClock"), def: true },
          { key: "enableKioskClock", label: t("enableKioskClock"), def: true },
          { key: "requireApprovalOutsideGeofence", label: t("requireApprovalOutsideGeofence"), def: true },
          { key: "requireApprovalOvertime", label: t("requireApprovalOvertime"), def: true },
          { key: "allowNoScheduleClockIn", label: t("allowNoScheduleClockIn"), def: false },
          { key: "allowManualRequests", label: t("allowManualRequests"), def: true },
          { key: "enableEmployeeSelfService", label: t("enableEmployeeSelfService"), def: true },
          { key: "showPayslipsToEmployees", label: t("showPayslipsToEmployees"), def: false },
          { key: "enableBranchManagerApprovals", label: t("enableBranchManagerApprovals"), def: true },
          { key: "trustRequireDeviceIntegrity", label: t("trustRequireDeviceIntegrity"), def: false },
          { key: "trustRequireFace", label: t("trustRequireFace"), def: false },
          { key: "trustRequireLiveness", label: t("trustRequireLiveness"), def: false },
          { key: "trustBlockCriticalRisk", label: t("trustBlockCriticalRisk"), def: false },
          { key: "emailNotifications", label: `${t("emailNotifications")} (${t("comingSoon")})`, def: true },
          { key: "whatsappNotifications", label: `${t("whatsappNotifications")} (${t("comingSoon")})`, def: false },
        ].map((f) => (
          <div key={f.key} className="flex items-center gap-2">
            <Checkbox id={f.key} name={f.key} value="true" defaultChecked={boolField(f.key, f.def)} />
            <Label htmlFor={f.key} className="text-sm">{f.label}</Label>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          {t("trustProviderNotice")}
        </div>
        <div className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          {t("verificationPolicyNotice")}
        </div>
      </div>

      {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
      {state.ok && <p className="text-xs text-brand-success">{t("savedMessage")}</p>}
      <Button type="submit" size="sm" disabled={pending}>{pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("saveSettings")}...</> : t("saveSettings")}</Button>
    </form>
  );
}
