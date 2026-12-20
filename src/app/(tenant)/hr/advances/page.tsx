/** /hr/advances — salary advances (سلفة): decide on requests, record advances, see deductions. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { HandCoins, Info, Lock } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { getManagedBranchIds, hasHrPermission } from "@/lib/hr/permissions";
import { defaultDeductMonth, deductMonthInputValue, monthStartKey } from "@/lib/hr/salary-advance-rules";
import { formatMoney } from "@/lib/money";
import { getStatusLabel } from "@/lib/status-labels";
import { formatDayKey, formatTenantDate, tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { AdvanceDecisionForm, CancelAdvanceButton, RecordAdvanceForm } from "./AdvanceForms";
import { PageHeader } from "@/components/app/PageHeader";
import { HandCoins as PageIcon } from "lucide-react";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-600 border-amber-200",
  APPROVED: "bg-blue-50 text-blue-600 border-blue-200",
  DEDUCTED: "bg-brand-success text-white border-transparent",
  REJECTED: "bg-destructive/10 text-destructive border-destructive/20",
  CANCELLED: "bg-muted text-muted-foreground border-border",
};

function LockedCard({ title, message }: { title: string; message: string }) {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Card className="border-dashed border-amber-300 bg-amber-50/40">
        <div className="pt-6 pb-6 text-center">
          <Lock className="mx-auto h-8 w-8 text-amber-500" />
          <h3 className="mt-2 text-sm font-semibold text-foreground">{title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{message}</p>
        </div>
      </Card>
    </div>
  );
}

export default async function SalaryAdvancesPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return null;
  if (session.role === "EMPLOYEE") return null;
  const tid = session.tenantId;
  const t = await getTranslations("hrAdvances");
  const locale = await getLocale();

  const feature = await canUseHrFeature(tid, "hr_advances");
  if (!feature.allowed) return <LockedCard title={t("featureGateTitle")} message={t("upgradeMessage")} />;
  if (!(await hasHrPermission("VIEW_PAYROLL"))) return <LockedCard title={t("title")} message={t("noPermission")} />;

  const canManage = await hasHrPermission("MANAGE_PAYROLL");
  const payrollEnabled = (await canUseHrFeature(tid, "hr_payroll")).allowed;
  const timeZone = await getCompanyTimeZone(tid);
  const today = tenantToday(timeZone);
  const currentYear = Number(today.ymd.slice(0, 4));
  const defaultMonth = deductMonthInputValue(defaultDeductMonth(today.ymd));

  // A branch manager with payroll rights through a custom role sees their branches only.
  const managedBranchIds = session.role === "BRANCH_MANAGER" ? await getManagedBranchIds(session.sub, tid) : null;
  const employeeScope = managedBranchIds ? { branchId: { in: managedBranchIds } } : {};

  const [advances, employees] = await Promise.all([
    db.salaryAdvance.findMany({
      where: { companyId: tid, ...(managedBranchIds ? { employee: employeeScope } : {}) },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } } } },
        deductInPayrollRun: { select: { id: true, month: true, year: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    canManage
      ? db.employee.findMany({
          where: { companyId: tid, deletedAt: null, status: "ACTIVE", ...employeeScope },
          select: { id: true, fullName: true, employeeCode: true },
          orderBy: { fullName: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const pending = advances.filter((a) => a.status === "PENDING");
  const sum = (rows: typeof advances) => rows.reduce((total, a) => total + a.amount, 0);
  const approvedTotal = sum(advances.filter((a) => a.status === "APPROVED"));
  const deductedThisYear = sum(advances.filter((a) => a.status === "DEDUCTED" && a.deductInPayrollRun?.year === currentYear));
  const monthLabel = (key: Date) => formatDayKey(key, locale, { year: "numeric", month: "long" });

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />

      {!payrollEnabled && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {t("payrollNotEnabled")}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-border p-4">
          <p className="text-2xl font-bold text-foreground">{formatMoney(sum(pending), "EGP", locale)}</p>
          <p className="text-xs text-muted-foreground">{t("pendingTotal")} · {t("pendingCount", { count: pending.length })}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-2xl font-bold text-foreground">{formatMoney(approvedTotal, "EGP", locale)}</p>
          <p className="text-xs text-muted-foreground">{t("approvedTotal")}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-2xl font-bold text-foreground">{formatMoney(deductedThisYear, "EGP", locale)}</p>
          <p className="text-xs text-muted-foreground">{t("deductedTotal")}</p>
        </Card>
      </div>

      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("pendingTitle")}</CardTitle></CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <EmptyState title={t("noPending")} icon={HandCoins} />
          ) : (
            <div className="divide-y divide-border/60">
              {pending.map((a) => (
                <div key={a.id} className="space-y-2 px-1 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link href={`/employees/${a.employee.id}`} className="font-medium text-foreground hover:underline">
                        {a.employee.fullName} ({a.employee.employeeCode})
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {t("requestedOn", { date: formatTenantDate(a.createdAt, timeZone, locale) })}
                        {a.employee.branch?.name ? ` · ${a.employee.branch.name}` : ""}
                      </p>
                      {a.reason && <p className="max-w-md truncate text-xs text-muted-foreground">{a.reason}</p>}
                    </div>
                    <p className="text-base font-semibold text-foreground">{formatMoney(a.amount, a.currency, locale)}</p>
                  </div>
                  {canManage && <AdvanceDecisionForm advanceId={a.id} defaultMonth={defaultMonth} />}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {canManage && (
        <Card className="border-border">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-semibold text-foreground">{t("recordTitle")}</CardTitle>
            <p className="text-xs text-muted-foreground">{t("recordHint")}</p>
          </CardHeader>
          <CardContent>
            <RecordAdvanceForm
              employees={employees.map((e) => ({ id: e.id, label: `${e.fullName} (${e.employeeCode})` }))}
              defaultMonth={defaultMonth}
            />
          </CardContent>
        </Card>
      )}

      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("allTitle")}</CardTitle></CardHeader>
        <CardContent>
          {advances.length === 0 ? (
            <EmptyState title={t("noAdvances")} icon={HandCoins} />
          ) : (
            <div className="divide-y divide-border/60">
              {advances.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-1 py-3">
                  <div>
                    <p className="font-medium text-foreground">{a.employee.fullName} ({a.employee.employeeCode})</p>
                    <p className="text-xs text-muted-foreground">
                      {t("requestedOn", { date: formatTenantDate(a.createdAt, timeZone, locale) })}
                      {a.status === "APPROVED" && a.deductMonth ? ` · ${t("deductIn", { month: monthLabel(a.deductMonth) })}` : ""}
                      {a.status === "DEDUCTED" && a.deductInPayrollRun ? " · " : ""}
                      {a.status === "DEDUCTED" && a.deductInPayrollRun && (
                        <Link href={`/hr/payroll-runs/${a.deductInPayrollRun.id}`} className="hover:underline">
                          {t("deductedIn", { month: monthLabel(monthStartKey(a.deductInPayrollRun.year, a.deductInPayrollRun.month)) })}
                        </Link>
                      )}
                    </p>
                    {a.decisionNote && <p className="max-w-md truncate text-xs text-muted-foreground">{t("decisionNote", { note: a.decisionNote })}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-foreground">{formatMoney(a.amount, a.currency, locale)}</span>
                    <Badge variant="outline" className={`text-xs ${STATUS_STYLE[a.status] ?? ""}`}>{getStatusLabel(a.status, locale)}</Badge>
                    {canManage && a.status === "APPROVED" && <CancelAdvanceButton advanceId={a.id} />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
