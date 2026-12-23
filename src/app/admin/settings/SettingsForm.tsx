"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { updateSettingsAction } from "@/app/admin/actions";
import type { Plan, SystemSetting } from "@prisma/client";
import { Loader2 } from "lucide-react";

export function SettingsForm({ settings, plans, companies, emailReady }: { settings: SystemSetting & { defaultPlan?: Plan | null }; plans: Plan[]; companies: Array<{ id: string; name: string }>; /** Emails can be sent. */ emailReady: boolean }) {
  const t = useTranslations("adminSettings");
  const [state, formAction] = useActionState(updateSettingsAction, { ok: false });
  const { pending } = useFormStatus();

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="defaultTrialDays">{t("defaultTrialDays")}</Label>
          <Input id="defaultTrialDays" name="defaultTrialDays" type="number" min={1} max={90} defaultValue={settings.defaultTrialDays} required />
        </div>
        <div>
          <Label htmlFor="defaultGracePeriodDays">{t("defaultGracePeriodDays")}</Label>
          <Input id="defaultGracePeriodDays" name="defaultGracePeriodDays" type="number" min={1} max={60} defaultValue={settings.defaultGracePeriodDays} required />
        </div>
        <div>
          <Label htmlFor="defaultCurrency">{t("defaultCurrency")}</Label>
          <Input id="defaultCurrency" name="defaultCurrency" defaultValue={settings.defaultCurrency} required />
        </div>
        <div>
          <Label htmlFor="defaultPlanId">{t("defaultPlan")}</Label>
          <Select name="defaultPlanId" defaultValue={settings.defaultPlanId ?? undefined}>
            <SelectTrigger id="defaultPlanId"><SelectValue placeholder={t("none")} /></SelectTrigger>
            <SelectContent>
              {plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="paymentProviderMode">{t("paymentProviderMode")}</Label>
          <Select name="paymentProviderMode" defaultValue={settings.paymentProviderMode}>
            <SelectTrigger id="paymentProviderMode"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="MANUAL">{t("manual")}</SelectItem>
              <SelectItem value="STRIPE">{t("stripePlaceholder")}</SelectItem>
              <SelectItem value="PAYMOB">{t("paymobPlaceholder")}</SelectItem>
              <SelectItem value="FAWRY">{t("fawryPlaceholder")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="supportEmail">{t("supportEmail")}</Label>
          <Input id="supportEmail" name="supportEmail" type="email" defaultValue={settings.supportEmail} required />
        </div>
        <div>
          <Label htmlFor="billingEmail">{t("billingEmail")}</Label>
          <Input id="billingEmail" name="billingEmail" type="email" defaultValue={settings.billingEmail} required />
        </div>
      </div>
      <div>
        <Label htmlFor="paymentInstructions">{t("paymentInstructions")}</Label>
        <p className="text-xs text-muted-foreground">{t("paymentInstructionsHint")}</p>
        <textarea id="paymentInstructions" name="paymentInstructions" rows={5} maxLength={2000} defaultValue={settings.paymentInstructions ?? ""} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
      </div>
      <div>
        <Label htmlFor="demoTenantId">{t("demoCompany")}</Label>
        <select id="demoTenantId" name="demoTenantId" defaultValue={settings.demoTenantId ?? ""} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-1/2">
          <option value="">{t("demoCompanyNone")}</option>
          {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select>
        <p className="mt-1 text-xs text-muted-foreground">{t("demoCompanyHint")}</p>
        <label className="mt-2 flex items-center gap-2 text-sm"><Checkbox name="demoIsFake" value="true" /> {t("demoIsFake")}</label>
      </div>
      <div>
        <div className="flex items-center gap-2">
          <Checkbox id="selfSignupEnabled" name="selfSignupEnabled" value="true" defaultChecked={settings.selfSignupEnabled} />
          <Label htmlFor="selfSignupEnabled" className="text-sm">{t("selfSignup")}</Label>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{t("selfSignupHint")}</p>
        {!emailReady ? <p className="mt-1 text-xs font-medium text-destructive">{t("selfSignupNeedsEmail")}</p> : null}
      </div>
      <div className="flex items-center gap-6 pt-2">
        <div className="flex items-center gap-2">
          <Checkbox id="manualActivationMode" name="manualActivationMode" value="true" defaultChecked={settings.manualActivationMode} />
          <Label htmlFor="manualActivationMode" className="text-sm">{t("manualActivationMode")}</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="maintenanceMode" name="maintenanceMode" value="true" defaultChecked={settings.maintenanceMode} />
          <Label htmlFor="maintenanceMode" className="text-sm">{t("maintenanceMode")}</Label>
        </div>
      </div>
      {state && !state.ok && state.error ? <p className="text-xs text-destructive">{state.error === "DEMO_CONFIRM" ? t("demoConfirm") : state.error}</p> : null}
      {state && state.ok ? <p className="text-xs text-brand-success">{t("savedMessage")}</p> : null}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("saving")}</> : t("saveSettings")}
      </Button>
    </form>
  );
}
