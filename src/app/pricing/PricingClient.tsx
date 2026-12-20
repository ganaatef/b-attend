"use client";
import Link from "next/link";
import { Check, ArrowRight, Sparkles } from "lucide-react";
import type { Plan, PlanFeature } from "@prisma/client";
import { useTranslations } from "next-intl";

import { SeatPriceCalculator, SeatPricingTiers } from "@/components/billing/SeatPricing";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";
import { PageHero } from "@/components/marketing/PageHero";
import { Aurora } from "@/components/marketing/Aurora";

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
      <PageHero title={ts("title")} subtitle={ts("subtitle")} />

      <section className="bg-background">
        <div className="mx-auto max-w-5xl space-y-12 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="ba-reveal">
            <SeatPricingTiers />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="ba-reveal">
              <SeatPriceCalculator />
            </div>

            <div className="ba-reveal space-y-5" style={{ "--i": 1 } as React.CSSProperties}>
              <div className="ba-ink relative isolate overflow-hidden rounded-2xl p-6">
                <Aurora grid={false} />
                <div className="relative z-10">
                  <h3 className="flex items-center gap-2 text-base font-bold text-white">
                    <Sparkles className="h-4 w-4 text-cyan-300" />
                    {t("trialDays", { days: trialDays })}
                  </h3>
                  <p className="mt-2 text-sm text-slate-300">
                    {ts("trialLimits", { employees: trialPlan?.maxEmployees ?? 10, branches: trialPlan?.maxBranches ?? 1 })}
                  </p>
                  <Link
                    href="/signup?plan=trial"
                    className="ba-on-dark mt-5 inline-flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15 sm:w-auto"
                  >
                    {t("startTrial")}
                  </Link>
                </div>
              </div>

              <div className="ba-surface rounded-2xl p-6">
                <h3 className="text-base font-bold text-foreground">{ts("allIncluded")}</h3>
                <ul className="mt-3 grid gap-1.5 text-sm text-foreground/90 sm:grid-cols-2">
                  {included.map((key) => (
                    <li key={key} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-success/15 text-brand-success"><Check className="h-3 w-3" /></span>
                      <span>{featureLabels[key] ?? key}</span>
                    </li>
                  ))}
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-success/15 text-brand-success"><Check className="h-3 w-3" /></span>
                    <span>{ts("hrIncluded")}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="ba-reveal ba-surface rounded-2xl p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {t("needCustom")}{" "}
              <Link href="/contact" className="font-semibold text-[#0b5cab] hover:underline">
                {t("talkToSales")} <ArrowRight className="inline h-3 w-3 rtl:rotate-180" />
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
