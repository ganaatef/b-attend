/** /admin/reports — subscription usage report (Super Admin) */
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { TenantStatusBadge, PlanBadge } from "@/components/badges/StatusBadges";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { FileBarChart } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { subscriptionMrr, totalMrr } from "@/lib/billing/mrr";
import { employeeCap } from "@/lib/billing/seat-pricing";
import { getLocale, getTranslations } from "next-intl/server";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { requirePlatformPage } from "@/lib/auth/platform-page-guard";

export async function generateMetadata() {
  return adminPageMetadata("adminReports");
}

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  await requirePlatformPage("reports");
  const t = await getTranslations("adminReports");
  const locale = await getLocale();
  const tenants = await db.tenant.findMany({
    include: { preferredPlan: true, subscription: { include: { plan: true } }, _count: { select: { employees: true, branches: true, punches: true } } },
    orderBy: { createdAt: "desc" },
  });

  const totalEmployees = tenants.reduce((s, t) => s + t._count.employees, 0);
  const totalBranches = tenants.reduce((s, t) => s + t._count.branches, 0);
  const totalPunches = tenants.reduce((s, t) => s + t._count.punches, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("summary", { tenants: tenants.length, employees: totalEmployees, branches: totalBranches, punches: totalPunches })}</p>
      </div>
      <Card className="border-border">
        {tenants.length === 0 ? <EmptyState title={t("noData")} icon={FileBarChart} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("tenant")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("plan")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("employees")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("branches")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("punches")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("mrr")}</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => {
                  const plan = t.subscription?.plan ?? t.preferredPlan;
                  // Same MRR rule as the admin dashboard: only active subscriptions count.
                  const mrr = subscriptionMrr(t.subscription);
                  return (
                    <tr key={t.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium text-foreground">{t.name}</td>
                      <td className="px-4 py-3">{plan ? <PlanBadge name={plan.name} isTrial={plan.isTrial} isCustom={plan.isCustom} /> : "—"}</td>
                      <td className="px-4 py-3"><TenantStatusBadge status={t.status} /></td>
                      <td className="px-4 py-3 text-muted-foreground">{t._count.employees} / {t.subscription?.plan ? employeeCap(t.subscription, t.subscription.plan) : (plan?.maxEmployees ?? "—")}</td>
                      <td className="px-4 py-3 text-muted-foreground">{t._count.branches} / {plan?.maxBranches ?? "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">{t._count.punches}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatMoney(mrr, t.subscription?.currency, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/30 font-semibold">
                  <td className="px-4 py-3 text-foreground" colSpan={3}>{t("total")}</td>
                  <td className="px-4 py-3 text-foreground">{totalEmployees}</td>
                  <td className="px-4 py-3 text-foreground">{totalBranches}</td>
                  <td className="px-4 py-3 text-foreground">{totalPunches}</td>
                  <td className="px-4 py-3 text-foreground">{formatMoney(totalMrr(tenants.map((tenant) => tenant.subscription)), "EGP", locale)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
