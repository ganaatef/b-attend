"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { updateAiSettingsAction } from "./actions";
import type { SystemSetting } from "@prisma/client";
import { Loader2 } from "lucide-react";

function SubmitButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("adminAi");
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("saving")}</> : t("saveSettings")}
    </Button>
  );
}

/**
 * The stored provider value "OPENAI_PLACEHOLDER" is an internal code; the
 * form shows it as "OpenAI" and says plainly when no API key is configured
 * (the app then uses the built-in templates).
 */
export function AiSettingsForm({ settings, openAiConfigured }: { settings: SystemSetting; openAiConfigured: boolean }) {
  const [state, formAction] = useActionState(updateAiSettingsAction, { ok: false });
  const t = useTranslations("adminAi");
  const openAiSelected = settings.aiProvider === "OPENAI_PLACEHOLDER";
  const checkbox = (name: keyof SystemSetting, label: string) => (
    <div className="flex items-center gap-2">
      <Checkbox id={name} name={name} value="true" defaultChecked={Boolean(settings[name])} />
      <Label htmlFor={name} className="text-sm">{label}</Label>
    </div>
  );

  return (
    <form action={formAction} className="space-y-4">
      {checkbox("aiModuleEnabled", t("moduleEnabled"))}
      <div>
        <Label htmlFor="aiProvider">{t("aiProvider")}</Label>
        <Select name="aiProvider" defaultValue={settings.aiProvider}>
          <SelectTrigger id="aiProvider" className="w-72"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="MOCK">{t("providerTemplates")}</SelectItem>
            <SelectItem value="OPENAI_PLACEHOLDER" disabled={!openAiConfigured && !openAiSelected}>
              {openAiConfigured ? t("providerOpenAi") : t("providerOpenAiNotConfigured")}
            </SelectItem>
          </SelectContent>
        </Select>
        <p className="mt-1 text-xs text-muted-foreground">
          {openAiConfigured ? t("openAiConfiguredHelp") : t("openAiNotConfiguredHelp")}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {checkbox("aiDailyCoachEnabled", t("dailyCoachEnabled"))}
        {checkbox("aiEmployeeInsightsEnabled", t("employeeInsightsEnabled"))}
        {checkbox("aiManagerInsightsEnabled", t("managerInsightsEnabled"))}
        {checkbox("allowOpenaiProvider", t("allowOpenAi"))}
        {checkbox("mockProviderEnabled", t("templatesEnabled"))}
        {checkbox("aiPrivacyModeEnabled", t("privacyMode"))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="maxAiGenerationsPerTenantPerMonth">{t("maxGenerations")}</Label>
          <Input id="maxAiGenerationsPerTenantPerMonth" name="maxAiGenerationsPerTenantPerMonth" type="number" min={0} max={100000} defaultValue={settings.maxAiGenerationsPerTenantPerMonth} />
        </div>
        <div>
          <Label htmlFor="aiDefaultLanguage">{t("defaultLanguage")}</Label>
          <Select name="aiDefaultLanguage" defaultValue={settings.aiDefaultLanguage}>
            <SelectTrigger id="aiDefaultLanguage" className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="EN">{t("languageEnglish")}</SelectItem>
              <SelectItem value="AR">{t("languageArabic")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {!state.ok && state.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state.ok && <p className="text-xs text-brand-success">{t("settingsSaved")}</p>}
      <SubmitButton />
    </form>
  );
}
