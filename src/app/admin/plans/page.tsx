/** /admin/plans */
import Link from "next/link";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PlanBadge } from "@/components/badges/StatusBadges";
import { Check, X } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { getTranslations, getLocale } from "next-intl/server";
import { displaySupportLevel } from "@/lib/locale-display";
import { adminPageMetadata } from "@/lib/admin-metadata";

export async function generateMetadata() {
  return adminPageMetadata("adminPlans");
}

export const dynamic = "force-dynamic";

export default async function PlansPage() {
  const t = await getTranslations("adminPlans");
  const locale = await getLocale();
  const plans = await db.plan.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { features: true, _count: { select: { subscriptions: true } } },
  });

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("planCount", { count: plans.length })}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        {plans.map((p) => (
          <Card key={p.id} className="border-border p-4">
            <div className="flex items-center justify-between">
              <PlanBadge name={p.name} isTrial={p.isTrial} isCustom={p.isCustom} />
              <span className="text-xs text-muted-foreground">{p._count.subscriptions} {t("subs")}</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {p.isTrial ? t("free") : p.isCustom ? t("custom") : `${formatMoney(p.priceMonthly, p.currency, locale)}${t("perMonth")}`}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
            <div className="mt-3 space-y-0.5 text-xs text-muted-foreground">
              <p>{p.maxBranches} {t("maxBranches")} · {p.maxEmployees} {t("maxEmployees")}</p>
              <p>{p.reportsLevel.toLowerCase()} reports · {p.auditRetentionDays}d audit</p>
              <p>{displaySupportLevel(p.supportLevel, locale)} support</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {p.features.filter((f) => f.enabled).slice(0, 5).map((f) => (
                <span key={f.key} className="rounded bg-brand-accent/10 px-1.5 py-0.5 text-xs font-medium text-brand-accent">{f.key}</span>
              ))}
              {p.features.filter((f) => f.enabled).length > 5 && <span className="text-xs text-muted-foreground">{t("more", { count: p.features.filter((f) => f.enabled).length - 5 })}</span>}
            </div>
            <Link href={`/admin/plans/${p.id}`} className="mt-3 block rounded-md bg-primary px-3 py-1.5 text-center text-xs font-semibold text-primary-foreground hover:bg-primary/90">{t("editPlan")}</Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
