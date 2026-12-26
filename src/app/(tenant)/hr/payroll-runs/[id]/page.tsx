import Link from "next/link";
import { notFound } from "next/navigation";
import { PayrollActionForm } from "./PayrollActionForm";
import { payrollApprovalBlockers, payrollFinancialBlockerDetails } from "@/lib/hr/payroll-approval";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { hasHrPermission } from "@/lib/hr/permissions";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { overtimeRequestPolicy } from "@/lib/attendance/overtime-requests";
import { formatNumber } from "@/lib/utils";
import {
  generatePayrollLinesAction,
  recalculatePayrollRunAction,
  movePayrollRunToReviewAction,
  approvePayrollRunAction,
  lockPayrollRunAction,
  cancelPayrollRunAction,
  reopenPayrollRunAction,
  createPayrollAdjustmentAction,
  approvePayrollAdjustmentAction,
  rejectPayrollAdjustmentAction,
  cancelPayrollAdjustmentAction,
  checkPayrollLockReadiness,
} from "../../actions";
import { getLocale, getTranslations } from "next-intl/server";
import { formatMoney } from "@/lib/money";
import { CreditCard, Lock, CheckCircle, Clock, XCircle, Eye, Download, Info, Landmark, FileText } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Banknote } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { Banknote as BanknoteIcon, MinusCircle as MinusCircleIcon, PlusCircle as PlusCircleIcon, TimerReset as TimerResetIcon, Users as UsersIcon, Wallet as WalletIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

import { runPeriod } from "@/lib/hr/payroll-period";
import { dayKeyFromYmd, formatDayKey } from "@/lib/time/tenant-time";

export const dynamic = "force-dynamic";
/** Its actions may work through a thousand employees. */
export const maxDuration = 300;


const statusConfig: Record<string, { label: string; cls: string; icon: typeof CreditCard }> = {
  DRAFT: { label: "Draft", cls: "bg-muted text-muted-foreground border-border", icon: Clock },
  REVIEW: { label: "In Review", cls: "bg-amber-50 text-amber-700 border-amber-200", icon: Eye },
  APPROVED: { label: "Approved", cls: "bg-blue-50 text-blue-600 border-blue-200", icon: CheckCircle },
  LOCKED: { label: "Locked", cls: "border-emerald-600/20 bg-emerald-50 text-emerald-800", icon: Lock },
  CANCELLED: { label: "Cancelled", cls: "bg-destructive/10 text-destructive border-destructive/20", icon: XCircle },
};

const adjustmentTypeLabels: Record<string, string> = {
  BONUS: "Bonus",
  DEDUCTION: "Deduction",
  ALLOWANCE: "Allowance",
  PENALTY: "Penalty",
  OVERTIME_ADJUSTMENT: "OT Adjustment",
  MANUAL_CORRECTION: "Manual Correction",
};

const adjustmentStatusCls: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "border-emerald-600/20 bg-emerald-50 text-emerald-800",
  REJECTED: "bg-destructive/10 text-destructive border-destructive/20",
  CANCELLED: "bg-muted text-muted-foreground border-border",
};


export default async function PayrollRunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const { id } = await params;
  const tid = session.tenantId;

  const t = await getTranslations("hrPayrollRuns");
  const tAdvances = await getTranslations("hrAdvances");
  const locale = await getLocale();
  const formatCurrency = (n: number) => formatMoney(n, "EGP", locale);

  const canView = (await hasHrPermission("VIEW_PAYROLL"));
  if (!canView) return <NoAccess />;

  const featureCheck = await canUseHrFeature(tid, "hr_payroll");
  if (!featureCheck.allowed) notFound();

  const statusLabel: Record<string, string> = {
    DRAFT: t("draft"),
    REVIEW: t("review"),
    APPROVED: t("approved"),
    LOCKED: t("locked"),
    CANCELLED: t("cancelled"),
  };

  const adjTypeLabel: Record<string, string> = {
    BONUS: t("adjustmentBonus"),
    DEDUCTION: t("adjustmentDeduction"),
    ALLOWANCE: t("adjustmentAllowance"),
    PENALTY: t("adjustmentPenalty"),
    OVERTIME_ADJUSTMENT: t("adjustmentOT"),
    MANUAL_CORRECTION: t("adjustmentManual"),
  };

  const run = await db.payrollRun.findFirst({
    where: { id, companyId: tid },
    include: {
      lines: {
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              branch: { select: { name: true } },
              department: { select: { name: true } },
            },
          },
        },
        orderBy: { employee: { fullName: "asc" } },
      },
      adjustments: {
        include: {
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
        orderBy: { createdAt: "desc" } as any,
      },
      salaryAdvances: {
        where: { status: "DEDUCTED" },
        include: { employee: { select: { id: true, fullName: true, employeeCode: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!run) notFound();

  const canManage = (await hasHrPermission("MANAGE_PAYROLL"));
  const cfg = statusConfig[run.status] ?? statusConfig.DRAFT;
  const Icon = cfg.icon;

  const totalBaseSalary = run.lines.reduce((s, l) => s + l.baseSalary, 0);
  const totalGrossAdditions = run.lines.reduce((s, l) => s + l.grossAdditions + l.ruleIncentives, 0);
  const totalGrossDeductions = run.lines.reduce((s, l) => s + l.grossDeductions + l.ruleDeductions, 0);
  const totalNetAmount = run.lines.reduce((s, l) => s + l.netAmount, 0);
  const totalOvertimeHours = run.lines.reduce((s, l) => s + l.overtimeHours, 0);

  const pendingAdjustments = run.adjustments.filter((a) => a.status === "PENDING");
  const showActions = canManage && run.status !== "CANCELLED" && run.status !== "LOCKED";

  // Overtime requests still waiting for a decision in this month: shown so
  // they don't disappear from review. They are not paid until approved and
  // the line is recalculated (a locked run is never recalculated).
  const otSettings = await db.companySettings.findUnique({ where: { companyId: tid } });
  const otPolicy = overtimeRequestPolicy(otSettings);
  const { start: monthStartKey, end: monthEndKey } = runPeriod(run);
  const unsureStart = await db.employee.findMany({
    where: { companyId: tid, startDateConfirmed: false, startDate: { gte: monthStartKey }, payrollRunLines: { some: { payrollRunId: run.id } } },
    select: { id: true, fullName: true, arabicName: true }, orderBy: { fullName: "asc" }, take: 100,
  });
  const pendingOvertime = otPolicy.active
    ? await db.approvalRequest.findMany({
        where: { companyId: tid, type: "OVERTIME", status: "PENDING", date: { gte: monthStartKey, lte: monthEndKey } },
        include: { employee: { select: { fullName: true, employeeCode: true } } },
        orderBy: { date: "asc" },
        take: 200,
      })
    : [];
  // Last calculation: the newest line (lines are recalculated one by one).
  const lastCalculatedAt = run.lines.reduce((latest, line) => (line.updatedAt > latest ? line.updatedAt : latest), run.createdAt);
  const decidedAfterRun = otPolicy.active && run.status !== "LOCKED"
    ? await db.approvalRequest.count({
        where: {
          companyId: tid,
          type: "OVERTIME",
          date: { gte: monthStartKey, lte: monthEndKey },
          OR: [{ approvedAt: { gt: lastCalculatedAt } }, { rejectedAt: { gt: lastCalculatedAt } }],
        },
      })
    : 0;

  const periodLocale = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const blockers = ["REVIEW", "DRAFT", "APPROVED"].includes(run.status) ? await payrollApprovalBlockers(run) : { missingClockOut: [], outdated: [] };
  const financial = ["DRAFT", "REVIEW", "APPROVED"].includes(run.status)
    ? await payrollFinancialBlockerDetails(run)
    : { employees: [], misplacedAdvance: false };
  const financialBlockers = financial.employees;
  const canApproveNow = pendingAdjustments.length === 0 && blockers.missingClockOut.length === 0 && blockers.outdated.length === 0 && financialBlockers.length === 0;
  const hasAttendanceBlockers = blockers.missingClockOut.length > 0 || blockers.outdated.length > 0;
  const lockReadiness = run.status === "APPROVED"
    ? await checkPayrollLockReadiness(run.id, tid)
    : null;

  const canLockNow = lockReadiness?.ready === true && !hasAttendanceBlockers && financialBlockers.length === 0;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("runTitle", { month: new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(run.year, run.month - 1, 1))), year: run.year })}
        description={
          <>
            {t("employeesCount", { count: run.lines.length })}
            {" · "}{t("periodRange", { from: formatDayKey(monthStartKey, periodLocale, { day: "numeric", month: "long" }), to: formatDayKey(monthEndKey, periodLocale, { day: "numeric", month: "long", year: "numeric" }) })}
            {run.notes && ` · ${run.notes}`}
          </>
        }
        icon={Banknote}
        back={{ href: "/hr/payroll-runs", label: t("backToRuns") }}
        actions={
          <Badge variant="outline" className={`text-xs ${cfg.cls}`}>
            <Icon className="me-1 h-3 w-3" />
            {statusLabel[run.status] ?? cfg.label}
          </Badge>
        }
      />
      {unsureStart.length > 0 && run.status !== "LOCKED" && run.status !== "CANCELLED" && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">{t("unsureStartTitle", { count: unsureStart.length })}</p>
          <p>{t("unsureStartHint")}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{unsureStart.map((e) => <Link key={e.id} href={`/employees/${e.id}`} className="font-semibold underline">{(locale === "ar" && e.arabicName) || e.fullName}</Link>)}</p>
        </div>
      )}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        {t("taxNote")}
      </div>

      {pendingOvertime.length > 0 || decidedAfterRun > 0 ? (
        <Card className="border-amber-300/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("otPendingTitle", { count: pendingOvertime.length })}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {run.status === "LOCKED" ? t("otPendingLocked") : t("otPendingHint")}
            </p>
          </CardHeader>
          <CardContent className="space-y-2">
            {decidedAfterRun > 0 && run.status !== "LOCKED" ? (
              <p className="rounded-lg border border-[#1e88e5]/25 bg-[#1e88e5]/5 px-3 py-2 text-sm text-[#0b4f94]">{t("otDecidedAfterRun", { count: decidedAfterRun })}</p>
            ) : null}
            {pendingOvertime.length > 0 ? (
              <ul className="divide-y divide-border/70 rounded-xl border border-border/70">
                {pendingOvertime.map((request) => (
                  <li key={request.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block font-semibold text-foreground">{request.employee.fullName} <span className="text-xs font-normal text-muted-foreground">{request.employee.employeeCode}</span></span>
                      <span className="block text-xs text-muted-foreground">{request.date ? request.date.toISOString().slice(0, 10) : "—"} · {t("otPendingMinutes", { minutes: request.proposedMinutes ?? 0 })}</span>
                    </span>
                    <Link href={`/approvals/${request.id}`} className="shrink-0 text-sm font-semibold text-[#0b5cab] hover:underline">{t("otOpenRequest")}</Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {blockers.missingClockOut.length > 0 && (
        <Card className="border-amber-300/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("openShiftsTitle", { count: blockers.missingClockOut.length })}</CardTitle>
            <p className="text-sm text-muted-foreground">{t(run.status === "APPROVED" ? "openShiftsApprovedHint" : "openShiftsHint")}</p>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border/70">
              {blockers.missingClockOut.slice(0, 50).map((open) => (
                <li key={open.employeeId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block font-semibold text-foreground">{run.lines.find((line) => line.employeeId === open.employeeId)?.employee.fullName}</span>
                    <span className="block text-xs text-muted-foreground">{open.days.map((ymd) => formatDayKey(dayKeyFromYmd(ymd), periodLocale, { day: "numeric", month: "long" })).join(locale === "ar" ? "، " : ", ")}</span>
                  </span>
                  <Link href={`/attendance/absences?month=${run.year}-${String(run.month).padStart(2, "0")}&employee=${open.employeeId}`} className="shrink-0 font-semibold text-[#0b5cab] hover:underline">{t("setClockOut")}</Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {showActions && (
        <Card className="border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">{t("actionsCard")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {run.status === "DRAFT" && run.lines.length === 0 && (
              <PayrollActionForm action={generatePayrollLinesAction.bind(null, run.id)}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-brand-success px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-success/90">
                  <CreditCard className="h-3.5 w-3.5" /> {t("generateLines")}
                </button>
              </PayrollActionForm>
            )}
            {run.status === "DRAFT" && run.lines.length > 0 && (
              <>
                <PayrollActionForm action={recalculatePayrollRunAction.bind(null, run.id)}>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40">
                    <CreditCard className="h-3.5 w-3.5" /> {t("recalculate")}
                  </button>
                </PayrollActionForm>
                <PayrollActionForm action={movePayrollRunToReviewAction.bind(null, run.id)}>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-brand-success px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-success/90">
                    <Eye className="h-3.5 w-3.5" /> {t("moveToReview")}
                  </button>
                </PayrollActionForm>
              </>
            )}
            {run.status === "REVIEW" && pendingAdjustments.length > 0 && <p className="w-full text-sm text-amber-800 dark:text-amber-200">{t("approveBlocked")}</p>}
            {financialBlockers.length > 0 && (
              <>
                <p className="w-full text-sm text-amber-800 dark:text-amber-200">{t(run.status === "APPROVED" ? "lockFinancialOutdated" : "approveFinancialOutdated", { count: financialBlockers.length })}</p>
                {financial.misplacedAdvance && <p className="w-full text-sm text-amber-800 dark:text-amber-200">{t("actionAdvanceLaterRun")}</p>}
                {financialBlockers.some(id => !run.lines.some(line => line.employeeId === id)) && <p className="w-full text-sm text-amber-800 dark:text-amber-200">{t("financialMissingLine")}</p>}
                {run.status === "REVIEW" && !financial.misplacedAdvance && blockers.outdated.length === 0 && <PayrollActionForm action={recalculatePayrollRunAction.bind(null, run.id)}>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40">{t("recalculate")}</button>
                </PayrollActionForm>}
              </>
            )}
            {(run.status === "REVIEW" || run.status === "APPROVED") && blockers.outdated.length > 0 && (
              <>
                <p className="w-full text-sm text-amber-800 dark:text-amber-200">{t(run.status === "APPROVED" ? "lockOutdated" : "approveOutdated", { count: blockers.outdated.length })}</p>
                <ul className="w-full text-sm text-muted-foreground list-disc ps-6">{blockers.outdated.slice(0, 50).map(id => <li key={id}>{run.lines.find(line => line.employeeId === id)?.employee.fullName}</li>)}</ul>
                {run.status === "REVIEW" && <PayrollActionForm action={recalculatePayrollRunAction.bind(null, run.id)}>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40">
                    <CreditCard className="h-3.5 w-3.5" /> {t("recalculate")}
                  </button>
                </PayrollActionForm>}
              </>
            )}
            {(run.status === "REVIEW" || run.status === "APPROVED") && (
              <PayrollActionForm action={reopenPayrollRunAction.bind(null, run.id)}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40">
                  <Clock className="h-3.5 w-3.5" /> {t("reopenRun")}
                </button>
              </PayrollActionForm>
            )}
            {run.status === "REVIEW" && canApproveNow && (
              <PayrollActionForm action={approvePayrollRunAction.bind(null, run.id)}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-brand-success px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-success/90">
                  <CheckCircle className="h-3.5 w-3.5" /> {t("approveRun")}
                </button>
              </PayrollActionForm>
            )}
            {run.status === "APPROVED" && (
              <PayrollActionForm action={lockPayrollRunAction.bind(null, run.id)}>
                <button
                  type="submit"
                  disabled={!canLockNow}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-white ${
                    !canLockNow
                      ? "bg-muted text-muted-foreground cursor-not-allowed"
                      : "bg-brand-success hover:bg-brand-success/90"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" /> {t("lockRun")}
                </button>
              </PayrollActionForm>
            )}
            {run.status !== "LOCKED" && run.status !== "CANCELLED" && (
              <PayrollActionForm action={cancelPayrollRunAction.bind(null, run.id)}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5">
                  <XCircle className="h-3.5 w-3.5" /> {t("cancelRun")}
                </button>
              </PayrollActionForm>
            )}
          </CardContent>
        </Card>
      )}

      {lockReadiness && (
        <Card className={`border ${canLockNow ? "border-emerald-200 bg-emerald-50/30" : "border-amber-200 bg-amber-50/30"}`}>
          <CardContent className="pt-3 pb-3">
            <div className="flex items-start gap-2">
              {canLockNow ? (
                <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
              ) : (
                <Info className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
              )}
              <div className="flex-1">
                <p className={`text-xs font-semibold ${canLockNow ? "text-emerald-700" : "text-amber-700"}`}>
                  {canLockNow
                    ? t("lockReady")
                    : t("resolveItems")}
                </p>
                {!canLockNow && (
                  <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs">
                    {lockReadiness.pendingAdjustments > 0 && (
                      <p className="text-amber-700">{t("pendingAdjustments")} {lockReadiness.pendingAdjustments}</p>
                    )}
                    {lockReadiness.pendingApprovalRequests > 0 && (
                      <p className="text-amber-700">{t("pendingApprovalRequests")} {lockReadiness.pendingApprovalRequests}</p>
                    )}
                    {lockReadiness.attendanceRequiresApproval > 0 && (
                      <p className="text-amber-700">{t("attendanceRequiringApproval")} {lockReadiness.attendanceRequiresApproval}</p>
                    )}
                    {lockReadiness.pendingAttendanceStatuses > 0 && (
                      <p className="text-amber-700">{t("missingClockOut")} {lockReadiness.pendingAttendanceStatuses}</p>
                    )}
                    {lockReadiness.pendingLeaveRequests > 0 && (
                      <p className="text-amber-700">{t("pendingLeaveRequests")} {lockReadiness.pendingLeaveRequests}</p>
                    )}
                    {lockReadiness.missingPayrollProfiles > 0 && (
                      <p className="text-amber-700">{t("missingPayrollProfiles")} {lockReadiness.missingPayrollProfiles}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <StatGrid columns={6}>
        <StatCard label={t("employeesMetric")} value={run.lines.length} icon={UsersIcon} />
        <StatCard label={t("baseSalaryMetric")} value={formatCurrency(totalBaseSalary)} icon={BanknoteIcon} />
        <StatCard label={t("overtimeHoursMetric")} value={<>{totalOvertimeHours.toFixed(1)}h</>} icon={TimerResetIcon} />
        <StatCard label={t("additionsMetric")} value={formatCurrency(totalGrossAdditions)} icon={PlusCircleIcon} tone="success" />
        <StatCard label={t("deductionsMetric")} value={formatCurrency(totalGrossDeductions)} icon={MinusCircleIcon} tone="danger" />
        <StatCard label={t("netAmountMetric")} value={formatCurrency(totalNetAmount)} icon={WalletIcon} />
      </StatGrid>

      <div className="flex flex-wrap items-center gap-2">
          <a href={`/print/payroll/${run.id}`} target="_blank" rel="noopener" className="ba-action ba-action--ghost">
            <FileText className="h-3.5 w-3.5" /> {t("printSheet")}
          </a>
          {run.status === "LOCKED" && (
            <Link
              href={`/api/tenant/hr/payroll-runs/${run.id}/excel`}
              className="ba-action ba-action--ghost"
            >
              <Download className="h-3.5 w-3.5" /> {t("exportExcel")}
            </Link>
          )}
          {canManage && (run.status === "APPROVED" || run.status === "LOCKED") && (
            <a href={`/api/tenant/hr/payroll-runs/${run.id}/bank-file`} className="ba-action ba-action--ghost">
              <Landmark className="h-3.5 w-3.5" /> {t("bankFile")}
            </a>
          )}
      </div>

      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">
            {t("linesCard", { count: run.lines.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {run.lines.length === 0 ? (
            <EmptyState title={t("noLines")} icon={CreditCard} />
          ) : (
            <div className="ba-table-wrap">
              <table className="ba-table text-xs">
                <thead>
                  <tr className="border-b border-border text-start text-muted-foreground">
                    <th className="pb-2 pe-4 font-medium">{t("tableEmployee")}</th>
                    <th className="pb-2 pe-4 font-medium">{t("tableCode")}</th>
                    <th className="pb-2 pe-4 font-medium">{t("tableBranch")}</th>
                    <th className="pb-2 pe-4 font-medium">{t("tableDept")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableSchd")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tablePres")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableAbs")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableLeave")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableOff")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableHours")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableOtHrs")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableLate")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableBaseSalary")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableAdditions")}</th>
                    <th className="pb-2 pe-4 font-medium text-end">{t("tableDeductions")}</th>
                    <th className="pb-2 font-medium text-end">{t("tableNet")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {run.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="py-2 pe-4 font-medium text-foreground">
                        <a href={`/print/payslip/${line.id}`} target="_blank" rel="noopener" className="hover:underline" title={t("printPayslip")}>
                          {line.employee.fullName} <FileText className="inline h-3 w-3 text-muted-foreground" />
                        </a>
                      </td>
                      <td className="py-2 pe-4 text-muted-foreground">{line.employee.employeeCode}</td>
                      <td className="py-2 pe-4 text-muted-foreground">{line.employee.branch?.name ?? "—"}</td>
                      <td className="py-2 pe-4 text-muted-foreground">{line.employee.department?.name ?? "—"}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.scheduledDays}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.presentDays}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.absentDays}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.leaveDays}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.offDays}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.workedHours.toFixed(1)}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.overtimeHours.toFixed(1)}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{line.lateMinutes}</td>
                      <td className="py-2 pe-4 text-end tabular-nums">{formatCurrency(line.baseSalary)}</td>
                      <td className="py-2 pe-4 text-end tabular-nums text-brand-success">
                        {line.grossAdditions + line.ruleIncentives > 0 ? <span title={line.ruleIncentives > 0 ? `${t("ruleIncentives")}: ${line.ruleIncentives}` : undefined}>{formatCurrency(line.grossAdditions + line.ruleIncentives)}</span> : "—"}
                      </td>
                      <td className="py-2 pe-4 text-end tabular-nums text-destructive">
                        {line.grossDeductions + line.ruleDeductions > 0 ? <span title={line.ruleDeductions > 0 ? `${t("ruleDeductions")}: ${line.ruleDeductions}` : undefined}>{formatCurrency(line.grossDeductions + line.ruleDeductions)}</span> : "—"}
                      </td>
                      <td
                        className="py-2 text-end tabular-nums font-medium"
                        title={`Insurance ${line.insuranceEmployee} · Tax ${line.incomeTax} · Martyrs fund ${line.martyrsFund} · Employer insurance ${line.insuranceEmployer}${line.statutoryCompanyPaid ? ` · Paid by company ${line.statutoryCompanyPaid}` : ""}`}
                      >
                        {formatCurrency(line.netAmount)}
                        {line.needsAccountant ? <span className="ms-1 text-amber-700" title={t("accountantReviewRequired")}>⚠</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border font-medium text-foreground">
                    <td className="pt-2 pe-4" colSpan={4}>{t("totals")}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{run.lines.reduce((s, l) => s + l.scheduledDays, 0)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{run.lines.reduce((s, l) => s + l.presentDays, 0)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{run.lines.reduce((s, l) => s + l.absentDays, 0)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{run.lines.reduce((s, l) => s + l.leaveDays, 0)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{run.lines.reduce((s, l) => s + l.offDays, 0)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{run.lines.reduce((s, l) => s + l.workedHours, 0).toFixed(1)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{totalOvertimeHours.toFixed(1)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{run.lines.reduce((s, l) => s + l.lateMinutes, 0)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums">{formatCurrency(totalBaseSalary)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums text-brand-success">{formatCurrency(totalGrossAdditions)}</td>
                    <td className="pt-2 pe-4 text-end tabular-nums text-destructive">{formatCurrency(totalGrossDeductions)}</td>
                    <td className="pt-2 text-end tabular-nums">{formatCurrency(totalNetAmount)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {run.salaryAdvances.length > 0 && (
        <Card className="border-border">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-semibold text-foreground">{tAdvances("runAdvancesTitle")}</CardTitle>
            <p className="text-xs text-muted-foreground">{tAdvances("runAdvancesHint")}</p>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border/60">
              {run.salaryAdvances.map((advance) => (
                <div key={advance.id} className="flex items-center justify-between px-1 py-2 text-sm">
                  <Link href={`/employees/${advance.employee.id}`} className="text-foreground hover:underline">
                    {advance.employee.fullName} ({advance.employee.employeeCode})
                  </Link>
                  <span className="font-medium text-foreground">{formatMoney(advance.amount, advance.currency, locale)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">
            {t("adjustmentsCard", { count: run.adjustments.length })}
            {pendingAdjustments.length > 0 && (
              <span className="ms-2 text-xs text-amber-700">({pendingAdjustments.length} pending)</span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {canManage && (run.status === "DRAFT" || run.status === "REVIEW") && (
            <PayrollActionForm action={createPayrollAdjustmentAction.bind(null, {})} className="grid gap-2 sm:grid-cols-5 items-end min-w-0">
              <input type="hidden" name="payrollRunId" value={run.id} />
              <div className="space-y-1">
                <Label htmlFor="adj-employeeId" className="text-xs">{t("formEmployeeId")}</Label>
                <Input id="adj-employeeId" name="employeeId" required placeholder={t("formEmployeeId")} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="adj-type" className="text-xs">{t("formType")}</Label>
                <select id="adj-type" name="type" required className="flex h-8 w-full rounded-lg border border-input bg-card px-2 text-xs">
                  <option value="BONUS">{t("adjustmentBonus")}</option>
                  <option value="DEDUCTION">{t("adjustmentDeduction")}</option>
                  <option value="ALLOWANCE">{t("adjustmentAllowance")}</option>
                  <option value="PENALTY">{t("adjustmentPenalty")}</option>
                  <option value="OVERTIME_ADJUSTMENT">{t("adjustmentOT")}</option>
                  <option value="MANUAL_CORRECTION">{t("adjustmentManual")}</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="adj-amount" className="text-xs">{t("formAmount")}</Label>
                <Input id="adj-amount" name="amount" type="number" min="1" required placeholder="0" className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="adj-reason" className="text-xs">{t("formReason")}</Label>
                <Input id="adj-reason" name="reason" required placeholder={t("formReason")} className="h-8 text-xs" />
              </div>
              <div>
                <button type="submit" className="ba-action">
                  {t("addAdjustment")}
                </button>
              </div>
            </PayrollActionForm>
          )}

          {run.adjustments.length === 0 ? (
            <EmptyState title={t("noAdjustments")} icon={CreditCard} />
          ) : (
            <div className="divide-y divide-border/60">
              {run.adjustments.map((adj) => (
                <div key={adj.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-medium text-foreground">
                      {adj.employee.fullName} ({adj.employee.employeeCode})
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {adjTypeLabel[adj.type] ?? adj.type} · {formatCurrency(adj.amount)}
                      {adj.reason && ` · ${adj.reason}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={`text-xs ${adjustmentStatusCls[adj.status] ?? ""}`}>
                      {adj.status}
                    </Badge>
                    {canManage && adj.status === "PENDING" && (run.status === "DRAFT" || run.status === "REVIEW") && (
                      <div className="flex gap-1">
                        <PayrollActionForm action={approvePayrollAdjustmentAction.bind(null, adj.id)}>
                          <button type="submit" className="inline-flex items-center gap-1 rounded-md bg-brand-success px-2 py-1 text-xs font-medium text-white hover:bg-brand-success/90">
                            <CheckCircle className="h-3 w-3" /> {t("approveRun")}
                          </button>
                        </PayrollActionForm>
                        <PayrollActionForm action={rejectPayrollAdjustmentAction.bind(null, adj.id)}>
                          <button type="submit" className="inline-flex items-center gap-1 rounded-md border border-destructive/30 px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/5">
                            <XCircle className="h-3 w-3" /> {t("rejectRun")}
                          </button>
                        </PayrollActionForm>
                        <PayrollActionForm action={cancelPayrollAdjustmentAction.bind(null, adj.id)}>
                          <button type="submit" className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-muted/40">
                            {t("cancelRun")}
                          </button>
                        </PayrollActionForm>
                      </div>
                    )}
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
