import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { resolveHrReportAccess, type HrReportId } from "@/lib/hr/report-access";
import { getHrReportCounts } from "@/lib/hr/report-counts";
import { requireActiveSubscription } from "@/lib/auth/tenant";
import { getTranslations } from "next-intl/server";
import {
  FileBarChart, Users, FileText, ClipboardList, CalendarDays,
  AlertTriangle, GraduationCap, Package, UserPlus, UserMinus,
  Wallet, CreditCard, Download, Lock, BarChart3,
} from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { FileBarChart as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

interface ReportCard {
  id: HrReportId;
  title: string;
  description: string;
  icon: typeof FileBarChart;
  href: string;
  count: number;
  color: string;
}

export default async function HRReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;

  const tid = session.tenantId;
  await searchParams;
  const t = await getTranslations("hrReports");
  const th = await getTranslations("hrDashboard");

  const access = await resolveHrReportAccess({ companyId: tid, userId: session.sub, legacyRole: session.role });
  if (!access.canView) return <NoAccess />;

  if (!access.hasCore) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Card className="border-dashed border-amber-300 bg-amber-50/40">
          <div className="pt-6 pb-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-500" />
            <h3 className="mt-2 text-sm font-semibold text-foreground">{th("requiresGrowthPlan")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{th("upgradeMessage")}</p>
          </div>
        </Card>
      </div>
    );
  }

  const canExportExcel = access.canExcel && (await requireActiveSubscription(tid));
  const counts = await getHrReportCounts(tid, access.grants);

  const reports: ReportCard[] = [
    {
      id: "employee-master",
      title: t("employeeMaster"),
      description: t("employeeMasterDesc"),
      icon: Users,
      href: "/api/tenant/hr/reports/excel?type=employee-master",
      count: counts.get("employee-master") ?? 0,
      color: "text-blue-600",
    },
    {
      id: "headcount",
      title: t("headcount"),
      description: t("headcountDesc"),
      icon: BarChart3,
      href: "/api/tenant/hr/reports/excel?type=headcount",
      count: counts.get("headcount") ?? 0,
      color: "text-blue-600",
    },
    {
      id: "contracts-expiry",
      title: t("contractsExpiry"),
      description: t("contractsExpiryDesc"),
      icon: FileText,
      href: "/api/tenant/hr/reports/excel?type=contracts-expiry",
      count: counts.get("contracts-expiry") ?? 0,
      color: "text-amber-700",
    },
    {
      id: "documents-expiry",
      title: t("documentsExpiry"),
      description: t("documentsExpiryDesc"),
      icon: ClipboardList,
      href: "/api/tenant/hr/reports/excel?type=documents-expiry",
      count: counts.get("documents-expiry") ?? 0,
      color: "text-amber-700",
    },
    {
      id: "missing-documents",
      title: t("missingDocuments"),
      description: t("missingDocumentsDesc"),
      icon: ClipboardList,
      href: "/api/tenant/hr/reports/excel?type=missing-documents",
      count: counts.get("missing-documents") ?? 0,
      color: "text-destructive",
    },
    {
      id: "leave-balance",
      title: t("leaveBalance"),
      description: t("leaveBalanceDesc"),
      icon: CalendarDays,
      href: "/api/tenant/hr/reports/excel?type=leave-balance",
      count: counts.get("leave-balance") ?? 0,
      color: "text-emerald-600",
    },
    {
      id: "leave-usage",
      title: t("leaveUsage"),
      description: t("leaveUsageDesc"),
      icon: CalendarDays,
      href: "/api/tenant/hr/reports/excel?type=leave-usage",
      count: counts.get("leave-usage") ?? 0,
      color: "text-emerald-600",
    },
    {
      id: "warnings",
      title: t("warnings"),
      description: t("warningsDesc"),
      icon: AlertTriangle,
      href: "/api/tenant/hr/reports/excel?type=warnings",
      count: counts.get("warnings") ?? 0,
      color: "text-orange-600",
    },
    {
      id: "training",
      title: t("training"),
      description: t("trainingDesc"),
      icon: GraduationCap,
      href: "/api/tenant/hr/reports/excel?type=training",
      count: counts.get("training") ?? 0,
      color: "text-violet-600",
    },
    {
      id: "assets",
      title: t("assets"),
      description: t("assetsDesc"),
      icon: Package,
      href: "/api/tenant/hr/reports/excel?type=assets",
      count: counts.get("assets") ?? 0,
      color: "text-cyan-600",
    },
    {
      id: "onboarding",
      title: t("onboarding"),
      description: t("onboardingDesc"),
      icon: UserPlus,
      href: "/api/tenant/hr/reports/excel?type=onboarding",
      count: counts.get("onboarding") ?? 0,
      color: "text-teal-600",
    },
    {
      id: "offboarding",
      title: t("offboarding"),
      description: t("offboardingDesc"),
      icon: UserMinus,
      href: "/api/tenant/hr/reports/excel?type=offboarding",
      count: counts.get("offboarding") ?? 0,
      color: "text-rose-600",
    },
    {
      id: "payroll-profiles",
      title: t("payrollProfiles"),
      description: t("payrollProfilesDesc"),
      icon: Wallet,
      href: "/api/tenant/hr/reports/excel?type=payroll-profiles",
      count: counts.get("payroll-profiles") ?? 0,
      color: "text-indigo-600",
    },
    {
      id: "payroll-runs",
      title: t("payrollRuns"),
      description: t("payrollRunsDesc"),
      icon: CreditCard,
      href: "/api/tenant/hr/reports/excel?type=payroll-runs",
      count: counts.get("payroll-runs") ?? 0,
      color: "text-indigo-600",
    },
  ];

  const visibleReports = reports.filter((r) => access.grants.has(r.id));

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        icon={PageIcon}
        actions={
          <>
            {canExportExcel && visibleReports.length > 0 && (
              <Link
                href="/api/tenant/hr/reports/excel?type=all"
                className="ba-action"
              >
                <Download className="h-3.5 w-3.5" /> {t("exportPermitted")}
              </Link>
            )}
          </>
        }
        description={
          <>
            {t("reportsAvailable", { count: visibleReports.length })}
            {(!access.tenantWide || [...access.grants.values()].some((grant) => !grant.tenantWide)) && ` · ${t("permissionScoped")}`}
          </>
        }
      />

      <div className="ba-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleReports.map((report) => {
          const Icon = report.icon;
          return (
            <Card key={report.id} className="ba-hover-lift border-border transition-shadow hover:shadow-[var(--shadow-lift)]">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-muted`}>
                      <Icon className={`h-4 w-4 ${report.color}`} />
                    </div>
                    <div>
                      <CardTitle className="text-sm font-semibold text-foreground">{report.title}</CardTitle>
                    </div>
                  </div>
                  <div className="text-end shrink-0"><span className="text-lg font-bold text-foreground">{report.count}</span><div className="text-[10px] text-muted-foreground">{t("sourceRecords")}</div></div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs text-muted-foreground mb-3">{report.description}</p>
                <div className="flex items-center gap-2">
                  {canExportExcel && (
                    <Link
                      href={report.href}
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/40"
                    >
                      <Download className="h-3 w-3" /> Excel
                    </Link>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {visibleReports.length === 0 && (
        <EmptyState
          title={t("noReports")}
          description={t("noReportsDesc")}
          icon={FileBarChart}
        />
      )}
    </div>
  );
}
