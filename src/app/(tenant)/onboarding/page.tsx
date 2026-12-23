/** /onboarding — the company setup, the same six steps the dashboard counts. */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { OnboardingWizard } from "./OnboardingWizard";
import { onboardingProgress } from "@/lib/onboarding/progress";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/PageHeader";
import { Rocket as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) redirect("/login?next=/onboarding");
  if (session.role === "EMPLOYEE") return <NoAccess />;

  const locale = await getLocale();
  const t = await getTranslations("onboarding");
  const [tenant, settings, branches, departments, policies, employees, schedules] = await Promise.all([
    db.tenant.findUnique({ where: { id: session.tenantId } }),
    db.companySettings.findUnique({ where: { companyId: session.tenantId } }),
    db.branch.findMany({ where: { companyId: session.tenantId, deletedAt: null } }),
    db.department.findMany({ where: { companyId: session.tenantId } }),
    db.shiftPolicy.findMany({ where: { companyId: session.tenantId } }),
    db.employee.findMany({ where: { companyId: session.tenantId, deletedAt: null } }),
    db.schedule.count({ where: { companyId: session.tenantId } }),
  ]);

  const stepLabels = {
    profile: t("stepProfile"),
    branch: t("stepBranch"),
    departments: t("stepDepartments"),
    policies: t("stepPolicies"),
    employees: t("stepEmployees"),
    schedules: t("stepSchedules"),
  };
  const progress = onboardingProgress({
    hasSettings: !!settings,
    branches: branches.length,
    departments: departments.length,
    policies: policies.length,
    employees: employees.length,
    schedules: schedules,
  });
  const steps = progress.steps.map((step) => ({ key: step.key, label: stepLabels[step.key], done: step.done }));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={t("welcome", { name: session.name })}
        description={t("intro", { company: (locale === "ar" ? (tenant?.nameAr || tenant?.name) : tenant?.name) ?? "" })}
        icon={PageIcon}
      />
      <Card>
        <CardContent className="pt-4">
          <p className="mb-3 text-sm font-semibold text-foreground">{t("stepsDone", { done: progress.done, total: progress.total })}</p>
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={s.key} className="flex items-center gap-3">
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${s.done ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : "bg-muted text-muted-foreground"}`}>{i + 1}</span>
                <span className="text-sm text-foreground">{s.label}</span>
                {s.done && <span className="text-xs text-brand-success">✓ {t("stepDone")}</span>}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      <OnboardingWizard
        tenant={tenant!}
        settings={settings}
        branches={branches}
        departments={departments}
        policies={policies}
        employees={employees}
        steps={steps}
      />
    </div>
  );
}
