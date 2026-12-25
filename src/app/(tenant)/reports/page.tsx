/** /reports — list of report types with filters + export buttons */
import { db } from "@/lib/db";
import { tenantDateRange } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Download, FileBarChart, FileText, CalendarClock, AlertTriangle, Clock, Building2, Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/PageHeader";
import { FileBarChart as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

const reportTypes = [
  { key: "daily", label: "Daily Attendance", description: "One row per employee per day. Includes clock-in/out times, late/early-leave minutes, status, exceptions.", icon: FileText },
  { key: "monthly", label: "Monthly Summary", description: "Per-employee totals: present/absent/leave/off days, late minutes, worked hours, overtime.", icon: CalendarClock },
  { key: "exceptions", label: "Exceptions", description: "Rows that require approval, or where status is LATE, EARLY_LEAVE, MISSING_CLOCK_OUT, OUTSIDE_GEOFENCE, ABSENT.", icon: AlertTriangle },
  { key: "overtime", label: "Overtime", description: "All rows where overtimeMinutes > 0. Shows approval status.", icon: Clock },
  { key: "branch", label: "Branch Attendance", description: "Grouped by branch: scheduled/present/absent/late days, worked hours, overtime hours.", icon: Building2 },
  { key: "payroll", label: "Payroll Export", description: "Payroll-ready per-employee summary with all the columns your payroll team needs.", icon: Wallet },
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; branchId?: string; departmentId?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const t = await getTranslations("reports");
  const isArabic = (await getLocale()) === "ar";
  const actor = { companyId: session.tenantId, userId: session.sub, legacyRole: session.role };
  const [viewScope, exportScope] = await Promise.all([
    getPermissionAccessScopes({ ...actor, permission: "reports.view" }),
    getPermissionAccessScopes({ ...actor, permission: "reports.export" }),
  ]);
  if (!hasTeamAccess(viewScope)) return <NoAccess />;
  const canExport = hasTeamAccess(exportScope);
  const filterScope = canExport ? exportScope : viewScope;

  const params = await searchParams;
  // Defaults: the 1st of the tenant's current month through the tenant's today.
  const { fromYmd: from, toYmd: to } = tenantDateRange(params.from, params.to, await getCompanyTimeZone(session.tenantId));

  const scopedPeople = { companyId: session.tenantId, ...teamEmployeeScopeWhere(filterScope) };
  const [branches, departments] = await Promise.all([
    db.branch.findMany({ where: { companyId: session.tenantId, deletedAt: null, ...(filterScope.tenant ? {} : { OR: [{ id: { in: filterScope.branchIds } }, { employees: { some: scopedPeople } }] }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.department.findMany({ where: { companyId: session.tenantId, ...(filterScope.tenant ? {} : { OR: [{ id: { in: filterScope.departmentIds } }, { employees: { some: scopedPeople } }] }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const queryParams = new URLSearchParams({ from, to });
  if (params.branchId) queryParams.set("branchId", params.branchId);
  if (params.departmentId) queryParams.set("departmentId", params.departmentId);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("csvExportInfo")}
        icon={PageIcon}
      />

      <p className="text-sm text-muted-foreground">{isArabic ? "التقارير حسب الصلاحيات؛ الحد 5000 سجل حضور. صغّر الفترة إذا تجاوز التقرير الحد." : "Reports are scoped to your permissions and limited to 5,000 attendance records. Narrow the period if needed."}</p>
      {!canExport && <p className="text-sm text-muted-foreground">{isArabic ? "ليس لديك صلاحية تصدير التقارير." : "You do not have report export permission."}</p>}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("filters")}</CardTitle></CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="from">{t("from")}</Label>
              <input id="from" name="from" type="date" defaultValue={from} className="flex h-9 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm" />
            </div>
            <div>
              <Label htmlFor="to">{t("to")}</Label>
              <input id="to" name="to" type="date" defaultValue={to} className="flex h-9 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm" />
            </div>
            <div>
              <Label htmlFor="branchId">{t("branch")}</Label>
              <select id="branchId" name="branchId" defaultValue={params.branchId ?? ""} className="flex h-9 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm">
                <option value="">{t("allBranches")}</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="departmentId">{t("department")}</Label>
              <select id="departmentId" name="departmentId" defaultValue={params.departmentId ?? ""} className="flex h-9 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm">
                <option value="">{isArabic ? "جميع الأقسام" : "All departments"}</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit" size="sm" variant="outline">{t("applyFilters")}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {reportTypes.map((r) => {
          const Icon = r.icon;
  const reportLabels: Record<string, { label: string; description: string }> = {
    daily: { label: t("dailyAttendance"), description: t("dailyAttendanceDesc") },
    monthly: { label: t("monthlySummary"), description: t("monthlySummaryDesc") },
    exceptions: { label: t("exceptions"), description: t("exceptionsDesc") },
    overtime: { label: t("overtimeReportLabel"), description: isArabic ? "الدقائق المسجلة والمطلوبة والمعتمدة والمؤهلة طبقًا للقواعد الحالية؛ والعمل في الراحة والعطلات." : "Recorded, requested, approved and rule-eligible overtime minutes; rest-day and holiday work." },
    branch: { label: t("branchAttendance"), description: t("branchAttendanceDesc") },
    payroll: { label: isArabic ? "مدخلات الحضور للرواتب" : "Payroll attendance inputs", description: isArabic ? "ملخص الحضور قبل حساب واعتماد المرتبات، وليس كشف صرف الرواتب." : "Attendance inputs before payroll calculation and approval; not a payment file." },
  };

  return (
            <Card key={r.key} className="ba-hover-lift border-border p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-accent/10 text-brand-accent"><Icon className="h-5 w-5" /></div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-foreground">{reportLabels[r.key].label}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{reportLabels[r.key].description}</p>
                </div>
              </div>
              {canExport && <div className="mt-4 flex gap-2">
                <a href={`/api/tenant/reports/csv?type=${r.key}&${queryParams.toString()}`} className="ba-action">
                  <Download className="h-3.5 w-3.5" /> {t("exportCSV")}
                </a>
              </div>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
