/** /settings/payroll-statutory — the company's own insurance, tax and martyrs fund setup. */
import { getTranslations } from "next-intl/server";
import { Landmark } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { PageHeader } from "@/components/app/PageHeader";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { loadRuleForMonth } from "@/lib/hr/payroll-rules";
import { payrollMonthOf } from "@/lib/hr/payroll-period";
import { statutoryConfigFrom, withLawFigures } from "@/lib/hr/statutory-config";
import { StatutoryForm } from "./StatutoryForm";

export const dynamic = "force-dynamic";

export default async function PayrollStatutoryPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const allowed = await evaluatePermission({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "payroll.manage" });
  if (!allowed.allowed) return <NoAccess />;
  const [settings, profiles, enrolled] = await Promise.all([
    db.companySettings.findUnique({ where: { companyId: session.tenantId }, select: { statutoryConfig: true } }),
    db.payrollProfile.count({ where: { companyId: session.tenantId, active: true } }),
    db.payrollProfile.count({ where: { companyId: session.tenantId, active: true, insuranceEnrolled: true } }),
  ]);
  const month = await payrollMonthOf(session.tenantId);
  const config = withLawFigures(statutoryConfigFrom(settings?.statutoryConfig), (await loadRuleForMonth("social_insurance", month.year, month.month))?.value);
  const t = await getTranslations("payrollStatutory");
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("title")} description={t("description")} icon={Landmark} />
      {!settings?.statutoryConfig && <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-foreground">{t("notSetUp")}</p>}
      {settings?.statutoryConfig && !config.confirmedAt && <p role="status" className="rounded-lg border-2 border-amber-500 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">{t("needsAccountant")}</p>}
      <StatutoryForm config={config} profiles={profiles} enrolled={enrolled} />
    </div>
  );
}
