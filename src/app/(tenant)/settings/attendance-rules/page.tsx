/** /settings/attendance-rules — company penalty and incentive rules (لائحة الجزاءات والحوافز). */
import { getLocale, getTranslations } from "next-intl/server";
import { Scale as PageIcon } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/PageHeader";
import { formatDayKey } from "@/lib/time/tenant-time";
import { AddRuleForm, RuleRowActions, TemplateButton } from "./RuleForms";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

const TRIGGERS = ["LATE", "EARLY_LEAVE", "ABSENT", "MISSING_CLOCK_OUT", "PERFECT_ATTENDANCE"] as const;

export default async function AttendanceRulesPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const t = await getTranslations("attendanceRules");
  const locale = await getLocale();
  const access = await evaluatePermission({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "company.settings.manage" });
  if (!access.allowed) return <div className="p-4 text-sm text-muted-foreground">{t("forbidden")}</div>;

  const [rules, settings] = await Promise.all([
    db.attendanceRule.findMany({ where: { companyId: session.tenantId }, orderBy: [{ trigger: "asc" }, { minMinutes: "asc" }, { fromOccurrence: "asc" }] }),
    db.companySettings.findUnique({ where: { companyId: session.tenantId }, select: { currency: true } }),
  ]);
  const currency = settings?.currency ?? "EGP";
  const dateLocale = locale === "ar" ? "ar-EG" : "en-GB";

  const amountText = (rule: (typeof rules)[number]) => {
    if (rule.value <= 0) return t("warningOnly");
    if (rule.amountType === "FIXED") return t("fixedAmount", { amount: rule.value.toLocaleString(dateLocale), currency });
    const named: Record<string, string> = { "0.25": t("quarterDay"), "0.5": t("halfDay"), "1": t("oneDay"), "2": t("twoDays") };
    return named[String(rule.value)] ?? t("dayFraction", { days: rule.value });
  };
  const conditionText = (rule: (typeof rules)[number]) => {
    const band = rule.trigger === "LATE" || rule.trigger === "EARLY_LEAVE"
      ? rule.maxMinutes !== null
        ? t("bandRange", { min: rule.minMinutes, max: rule.maxMinutes })
        : t("bandFrom", { min: rule.minMinutes })
      : rule.trigger === "PERFECT_ATTENDANCE"
        ? t("graceMinutes", { min: rule.minMinutes })
        : "";
    const times = rule.trigger === "PERFECT_ATTENDANCE"
      ? ""
      : rule.toOccurrence === rule.fromOccurrence
        ? t("timeExact", { n: rule.fromOccurrence })
        : rule.toOccurrence === null
          ? t("timeFrom", { n: rule.fromOccurrence })
          : t("timeRange", { from: rule.fromOccurrence, to: rule.toOccurrence });
    return [band, times].filter(Boolean).join(" · ");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle")} icon={PageIcon} back={{ href: "/settings/work-rules", label: t("back") }} />

      <div className="rounded-2xl border border-[#1e88e5]/25 bg-[#1e88e5]/5 p-4 text-sm leading-relaxed text-[#0b4f94]">
        <p className="font-semibold">{t("howTitle")}</p>
        <ul className="mt-1 list-disc space-y-1 ps-5">
          <li>{t("how1")}</li>
          <li>{t("how2")}</li>
          <li>{t("how3")}</li>
          <li>{t("how4")}</li>
        </ul>
      </div>

      {rules.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 p-5">
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
            <TemplateButton />
          </CardContent>
        </Card>
      ) : (
        TRIGGERS.filter((trigger) => rules.some((r) => r.trigger === trigger)).map((trigger) => (
          <Card key={trigger}>
            <CardHeader className="pb-2"><CardTitle className="text-base font-semibold text-foreground">{t(`trigger_${trigger}`)}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {rules.filter((r) => r.trigger === trigger).map((rule) => (
                <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{conditionText(rule) || t(`trigger_${trigger}`)}</p>
                    <p className={`text-sm ${rule.kind === "INCENTIVE" ? "text-emerald-700" : rule.value > 0 ? "text-destructive" : "text-amber-700"}`}>
                      {rule.kind === "INCENTIVE" ? t("incentive") : t("penalty")}: {amountText(rule)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {rule.active && rule.effectiveFrom
                        ? t("activeFrom", { date: formatDayKey(rule.effectiveFrom, dateLocale, { year: "numeric", month: "long", day: "numeric" }) })
                        : t("inactive")}
                    </p>
                  </div>
                  <RuleRowActions ruleId={rule.id} active={rule.active} />
                </div>
              ))}
            </CardContent>
          </Card>
        ))
      )}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base font-semibold text-foreground">{t("addTitle")}</CardTitle></CardHeader>
        <CardContent><AddRuleForm currency={currency} /></CardContent>
      </Card>
    </div>
  );
}
