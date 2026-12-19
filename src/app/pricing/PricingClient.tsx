"use client";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import type { Plan, PlanFeature } from "@prisma/client";
import { useTranslations } from "next-intl";

import { SeatPriceCalculator, SeatPricingTiers } from "@/components/billing/SeatPricing";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";

type PlanWithFeatures = Plan & { features: PlanFeature[] };

const featureOrder = [
  "mobile_clock",
  "kiosk",
  "csv_export",
  "approvals",
  "audit_log",
  "notifications",
  "support_tickets",
  "leave_requests",
  "permission_requests",
  "bulk_schedules",
  "multi_branch",
  "advanced_reports",
  "advanced_geofence",
];

export function PricingClient({ plans, trialDays }: { plans: PlanWithFeatures[]; trialDays: number }) {
  const t = useTranslations("pricing");
  const ts = useTranslations("seatPricing");

  const featureLabels: Record<string, string> = {
    mobile_clock: t("mobileClockInOut"),
    kiosk: t("kioskMode"),
    csv_export: t("csvExportBom"),
    approvals: t("approvalWorkflows"),
    audit_log: t("auditLogFeature"),
    notifications: t("inAppNotifications"),
    support_tickets: t("supportTickets"),
    leave_requests: t("leaveManagement"),
    permission_requests: t("permissionRequests"),
    bulk_schedules: t("bulkScheduleGen"),
    multi_branch: t("multiBranchMgmt"),
    advanced_reports: t("advancedReports"),
    advanced_geofence: t("advancedGeofence"),
  };

  const trialPlan = plans.find((plan) => plan.isTrial);
  const seatPlan = plans.find((plan) => plan.slug === SEAT_PLAN_SLUG);
  const included = seatPlan
    ? featureOrder.filter((key) => seatPlan.features.some((feature) => feature.key === key && feature.enabled))
    : featureOrder;

  return (
    <>
      <section className="border-b border-border bg-gradient-to-b from-card to-background">
        <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{ts("title")}</h1>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base">{ts("subtitle")}</p>
        </div>
      </section>

      <section className="bg-background">
        <div className="mx-auto max-w-5xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
          <SeatPricingTiers />

          <div className="grid gap-5 lg:grid-cols-2">
            <SeatPriceCalculator />

            <div className="space-y-5">
              <div className="rounded-xl border border-border bg-card p-5">
                <h3 className="text-sm font-semibold text-foreground">{t("trialDays", { days: trialDays })}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {ts("trialLimits", { employees: trialPlan?.maxEmployees ?? 10, branches: trialPlan?.maxBranches ?? 1 })}
                </p>
                <Link
                  href="/signup?plan=trial"
                  className="mt-4 inline-flex w-full items-center justify-center rounded-md border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted sm:w-auto"
                >
                  {t("startTrial")}
                </Link>
              </div>

              <div className="rounded-xl border border-border bg-card p-5">
                <h3 className="text-sm font-semibold text-foreground">{ts("allIncluded")}</h3>
                <ul className="mt-3 grid gap-1.5 text-sm text-foreground/90 sm:grid-cols-2">
                  {included.map((key) => (
                    <li key={key} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-success" />
                      <span>{featureLabels[key] ?? key}</span>
                    </li>
                  ))}
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-success" />
                    <span>{ts("hrIncluded")}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-5 text-center">
            <p className="text-sm text-muted-foreground">
              {t("needCustom")}{" "}
              <Link href="/contact" className="font-semibold text-brand-accent hover:underline">
                {t("talkToSales")} <ArrowRight className="inline h-3 w-3 rtl:rotate-180" />
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
