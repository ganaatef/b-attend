import Link from "next/link";
import { PublicLayout } from "@/components/layout/PublicLayout";
import {
  Clock, MapPin, Building2, CalendarClock, CheckSquare,
  FileBarChart, Download, ShieldCheck, Users, Bell, Lock,
  ArrowRight, TabletSmartphone, ScrollText, Settings, CreditCard,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";
import { Aurora } from "@/components/marketing/Aurora";
import { Tilt } from "@/components/motion/Tilt";

export default async function FeaturesPage() {
  const t = await getTranslations("features");

  const groups = [
    {
      title: t("attendanceClock"),
      items: [
        { icon: Clock, title: t("mobileClockIn"), body: t("mobileClockInDesc") },
        { icon: MapPin, title: t("gpsGeofence"), body: t("gpsGeofenceDesc") },
        { icon: TabletSmartphone, title: t("branchKiosk"), body: t("branchKioskDesc") },
        { icon: ShieldCheck, title: t("antiFake"), body: t("antiFakeDesc") },
      ],
    },
    {
      title: t("scheduling"),
      items: [
        { icon: CalendarClock, title: t("shiftPolicies"), body: t("shiftPoliciesDesc") },
        { icon: CalendarClock, title: t("overnight"), body: t("overnightDesc") },
        { icon: Building2, title: t("bulkSchedule"), body: t("bulkScheduleDesc") },
        { icon: CheckSquare, title: t("approvalWorkflow"), body: t("approvalWorkflowDesc") },
      ],
    },
    {
      title: t("reportsExports"),
      items: [
        { icon: FileBarChart, title: t("dailyAttendance"), body: t("dailyAttendanceDesc") },
        { icon: FileBarChart, title: t("monthlySummary"), body: t("monthlySummaryDesc") },
        { icon: FileBarChart, title: t("exceptionsOvertime"), body: t("exceptionsOvertimeDesc") },
        { icon: Download, title: t("csvExport"), body: t("csvExportDesc") },
      ],
    },
    {
      title: t("multiTenant"),
      items: [
        { icon: Users, title: t("rolesPermissions"), body: t("rolesPermissionsDesc") },
        { icon: Lock, title: t("tenantIsolation"), body: t("tenantIsolationDesc") },
        { icon: ScrollText, title: t("auditLog"), body: t("auditLogDesc") },
        { icon: CreditCard, title: t("subscriptionBilling"), body: t("subscriptionBillingDesc") },
      ],
    },
    {
      title: t("adminOps"),
      items: [
        { icon: ShieldCheck, title: t("superAdmin"), body: t("superAdminDesc") },
        { icon: Bell, title: t("notifications"), body: t("notificationsDesc") },
        { icon: Settings, title: t("customerSettings"), body: t("customerSettingsDesc") },
        { icon: ScrollText, title: t("complianceReady"), body: t("complianceReadyDesc") },
      ],
    },
  ];

  return (
    <PublicLayout>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      <section className="bg-background">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="space-y-16">
            {groups.map((g) => (
              <div key={g.title}>
                <h2 className="ba-reveal flex items-center gap-3 text-xl font-bold text-foreground sm:text-2xl">
                  <span aria-hidden="true" className="h-6 w-1.5 rounded-full bg-gradient-to-b from-[#1e88e5] to-[#22d3ee]" />
                  {g.title}
                </h2>
                <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {g.items.map((it, i) => {
                    const Icon = it.icon;
                    return (
                      <div key={it.title} className="ba-reveal" style={{ "--i": i } as React.CSSProperties}>
                        <Tilt max={7} glare lift={10} className="h-full" innerClassName="ba-surface h-full rounded-2xl p-5">
                          <div
                            className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b2545] to-[#1e88e5] text-white shadow-lg shadow-sky-700/25"
                            style={{ transform: "translateZ(30px)" }}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <h3 className="text-sm font-bold text-foreground" style={{ transform: "translateZ(18px)" }}>{it.title}</h3>
                          <p className="mt-1.5 text-sm text-muted-foreground" style={{ transform: "translateZ(10px)" }}>{it.body}</p>
                        </Tilt>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="ba-reveal ba-ink relative isolate mt-20 overflow-hidden rounded-[2rem] px-6 py-14 text-center sm:px-12">
            <Aurora />
            <div className="relative z-10">
              <h2 className="text-balance text-2xl font-bold text-white sm:text-3xl">
                <span className="ba-gradient-text">{t("readyToStart")}</span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
                {t("readyToStartDesc")}
              </p>
              <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/signup"
                  className="ba-btn-glow ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold"
                >
                  {t("startTrial")} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
                <Link
                  href="/request-demo"
                  className="ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  {t("bookDemo")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
