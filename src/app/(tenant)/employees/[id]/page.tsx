/** /employees/[id] — Enhanced employee profile with 10 permission-aware HR tabs */
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { notFound } from "next/navigation";
import { ApproveLeaveButton } from "@/components/hr/ApproveLeaveButton";
import { workedDayLabels } from "@/lib/hr/worked-leave-days";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission, getPermissionAccessScopes } from "@/lib/auth/authorization";
import { employeeDirectoryWhere } from "@/lib/auth/employee-directory-scope";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { formatNumber, formatDateTime } from "@/lib/utils";
import { getTenantTimeZone } from "@/lib/auth/tenant";
import { getRolePermissions, getManagedBranchIds, type HrPermission } from "@/lib/hr/permissions";
import { rejectLeaveRequestAction } from "@/app/(tenant)/hr/actions";
import { DocumentLink } from "@/components/forms/DocumentLink";
import {
  User as UserIcon, Clock, ClipboardList, FileText, CalendarDays,
  GraduationCap, Package, AlertTriangle, Wallet, ScrollText, Lock,
  UserPlus, UserMinus,
} from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { ensureLeaveBalances } from "@/lib/hr/leave-balances";
import { leaveTypeDisplayName } from "@/lib/hr/leave-rules";
import { formatDayKey, tenantToday } from "@/lib/time/tenant-time";
import { WorkRulesCard } from "./WorkRulesCard";
import { loadChart, peopleUnder } from "@/lib/org/reporting";
import { PlacementCard } from "./PlacementCard";
import { parseWeekendDays } from "@/lib/weekdays";
import { whatsappLink, whatsappNumber } from "@/lib/share/whatsapp";
import { resolveWeeklyDaysOff } from "@/lib/attendance/work-rules";
import { weekdayLabelsAr, weekdayLabelsEn, dateLocale } from "@/lib/locale-display";
import { displayEmploymentType, displayPunchType, displayDocumentType, displayContractType, displayWarningType, displayPaymentMethod, displayAuditAction } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { Users as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

import { resetEmployeeDevice } from "@/lib/attendance/device-lock";
import { canRunInvestigations } from "@/lib/hr/investigations";
import { logTenantEvent } from "@/lib/auth/audit";
import { dayKeyFromYmd, isYmd } from "@/lib/time/tenant-time";
import { revalidatePath } from "next/cache";
import { returnToWorkAction } from "../../hr/actions";

export const dynamic = "force-dynamic";

async function saveStartDateAction(formData: FormData) {
  "use server";
  const s = await getSession();
  if (!s?.tenantId || s.kind !== "tenant") return;
  const ymd = String(formData.get("startDate") ?? "");
  const target = await db.employee.findFirst({ where: { id: String(formData.get("employeeId") ?? ""), companyId: s.tenantId, deletedAt: null }, select: { id: true, branchId: true, departmentId: true, userId: true, startDate: true } });
  if (!target || !isYmd(ymd)) return;
  const allowed = await evaluatePermission({ companyId: s.tenantId, userId: s.sub, legacyRole: s.role, permission: "employees.edit", scope: { branchId: target.branchId, departmentId: target.departmentId, targetUserId: target.userId } });
  if (!allowed.allowed) return;
  await db.employee.update({ where: { id: target.id }, data: { startDate: dayKeyFromYmd(ymd), startDateConfirmed: true } });
  await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "START_DATE_SET", entityType: "Employee", entityId: target.id, beforeData: { startDate: target.startDate }, afterData: { startDate: ymd } });
  revalidatePath(`/employees/${target.id}`);
}

async function resetDeviceAction(formData: FormData) {
  "use server";
  const s = await getSession();
  if (!s?.tenantId || s.kind !== "tenant") return;
  const employeeId = String(formData.get("employeeId") ?? "");
  await resetEmployeeDevice({ companyId: s.tenantId, userId: s.sub, role: s.role, email: s.email }, employeeId);
  revalidatePath(`/employees/${employeeId}`);
}

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function EmployeeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const face = await getTranslations("employeeFaceVerification");
  const t = await getTranslations("employees");
  const tA = await getTranslations("approvals");
  const td = await getTranslations("documents");
  const tDocs = await getTranslations("hrDocuments");
  const locale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const { id } = await params;
  const tid = session.tenantId;
  const role = session.role;
  const scopes = await getPermissionAccessScopes({
    companyId: tid, userId: session.sub, legacyRole: role, permission: "employees.view",
  });
  const where = employeeDirectoryWhere(tid, session.sub, scopes);
  if (!where) notFound();

  const employee = await db.employee.findFirst({
    where: { ...where, id },
    include: { branch: true, department: true, division: { select: { name: true } }, jobTitleRef: true, defaultShiftPolicy: true },
  });
  if (!employee) notFound();
  const timeZone = await getTenantTimeZone(tid);

  const biometricAccess = await evaluatePermission({
    companyId: tid,
    userId: session.sub,
    legacyRole: session.role,
    permission: "biometrics.manage",
    scope: {
      branchId: employee.branchId,
      departmentId: employee.departmentId,
      targetUserId: employee.userId,
    },
  });

  const employeeScope = { branchId: employee.branchId, departmentId: employee.departmentId, targetUserId: employee.userId };
  const [workRulesAccess, attendanceAccess, employeeLogin] = await Promise.all([
    evaluatePermission({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "employees.edit", scope: employeeScope }),
    evaluatePermission({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "attendance.manage", scope: employeeScope }),
    employee.userId ? db.user.findFirst({ where: { id: employee.userId, companyId: tid }, select: { role: true } }) : Promise.resolve(null),
  ]);
  const isManagerByRole = !!employeeLogin && employeeLogin.role !== "EMPLOYEE";
  // Choices for moving the employee (the action re-checks the destination scope).
  const placementOptions = workRulesAccess.allowed ? await (async () => {
    const [branches, departments, divisions] = await Promise.all([
      db.branch.findMany({ where: { companyId: tid, deletedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      db.department.findMany({ where: { companyId: tid, active: true }, select: { id: true, name: true, division: { select: { name: true } } }, orderBy: { name: "asc" } }),
      db.division.findMany({ where: { companyId: tid, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    const [canChoose, chart] = await Promise.all([
      evaluatePermission({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "departments.manage" }),
      loadChart(tid),
    ]);
    const below = new Set([employee.id, ...peopleUnder(chart, employee.id)]);
    const bossId = chart.bossOf.get(employee.id);
    const people = canChoose.allowed
      ? await db.employee.findMany({ where: { companyId: tid, deletedAt: null, status: { not: "LEFT" } }, select: { id: true, fullName: true, arabicName: true, jobTitle: true }, orderBy: { fullName: "asc" }, take: 5000 })
      : [];
    const label = (p: { fullName: string; arabicName: string | null; jobTitle: string | null }) => [p.arabicName || p.fullName, p.jobTitle].filter(Boolean).join(" · ");
    const boss = people.find((p) => p.id === bossId);
    return {
      // Someone under this employee in the chain cannot be their manager.
      managers: canChoose.allowed ? people.filter((p) => p.id === employee.managerId || !below.has(p.id)).map((p) => ({ id: p.id, name: label(p) })) : null,
      autoManager: boss && !chart.chosen.has(employee.id) ? label(boss) : null,
      branches, departments: departments.map((d) => ({ id: d.id, name: d.name, divisionName: d.division?.name ?? null })), divisions };
  })() : null;
  const isSelf = session.sub === employee.userId;
  const isBranchManager = role === "BRANCH_MANAGER";
  const isOwnerOrHr = role === "COMPANY_OWNER" || role === "HR_ADMIN";
  const managedBranchIds = isBranchManager ? await getManagedBranchIds(session.sub, tid) : [];
  const inManagedBranch = isBranchManager && employee.branchId && managedBranchIds.includes(employee.branchId);

  const canViewSensitive = hasPerm(role, "VIEW_EMPLOYEE_SENSITIVE_DATA");
  const canViewPayroll = hasPerm(role, "VIEW_PAYROLL") || hasPerm(role, "MANAGE_PAYROLL");
  const canApproveLeave = hasPerm(role, "APPROVE_LEAVE");
  const canManageWarnings = hasPerm(role, "MANAGE_WARNINGS");

  const weekdayLabels = locale === "ar" ? weekdayLabelsAr : weekdayLabelsEn;
  const daysText = (days: string[]) => days.length === 0 ? t("noDaysOff") : days.map((d) => weekdayLabels[d] ?? d).join(locale === "ar" ? "، " : ", ");
  const policyDaysLabel = employee.defaultShiftPolicy ? daysText(parseWeekendDays(employee.defaultShiftPolicy.weekendDays)) : undefined;
  const effectiveDaysOff = daysText(resolveWeeklyDaysOff(employee, employee.defaultShiftPolicy));
  const effectiveDailyMinutes = employee.dailyWorkMinutes ?? employee.defaultShiftPolicy?.overtimeStartsAfterMinutes ?? null;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const currentYear = Number(tenantToday(timeZone, now).ymd.slice(0, 4));
  const isArabic = locale.startsWith("ar");
  await ensureLeaveBalances(tid, id, currentYear);

  const [
    attendanceDays, punches, requests, documents, contracts,
    leaveBalances, leaveRequests, trainingAssignments, assetAssignments,
    warnings, payrollProfile, auditLogs, onboardingTasks, offboardingTasks,
    recentPayrollLines, recentAdjustments,
  ] = await Promise.all([
    db.attendanceDay.findMany({ where: { employeeId: id, date: { gte: monthStart } }, orderBy: { date: "desc" }, take: 31 }),
    db.punch.findMany({ where: { employeeId: id }, orderBy: { timestamp: "desc" }, take: 20 }),
    db.approvalRequest.findMany({ where: { employeeId: id }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.employeeDocument.findMany({ where: { employeeId: id }, orderBy: { createdAt: "desc" } }),
    db.employeeContract.findMany({ where: { employeeId: id }, orderBy: { startDate: "desc" } }),
    db.leaveBalance.findMany({ where: { companyId: tid, employeeId: id, year: currentYear }, include: { leaveType: true }, orderBy: { leaveType: { name: "asc" } } }),
    db.leaveRequest.findMany({ where: { employeeId: id }, include: { leaveType: { select: { name: true, code: true, paid: true, requiresDocument: true } } }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.trainingAssignment.findMany({ where: { employeeId: id }, include: { course: true }, orderBy: { createdAt: "desc" } }),
    db.assetAssignment.findMany({ where: { employeeId: id }, include: { asset: true }, orderBy: { createdAt: "desc" } }),
    db.employeeWarning.findMany({ where: { employeeId: id }, orderBy: { date: "desc" } }),
    db.payrollProfile.findUnique({ where: { employeeId: id } }),
    db.auditLog.findMany({ where: { entityId: id, companyId: tid }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.onboardingTask.findMany({ where: { employeeId: id }, orderBy: { createdAt: "desc" } }),
    db.offboardingTask.findMany({ where: { employeeId: id }, orderBy: { createdAt: "desc" } }),
    db.payrollRunLine.findMany({ where: { employeeId: id, companyId: tid }, include: { payrollRun: { select: { month: true, year: true, status: true } } }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.payrollAdjustment.findMany({ where: { employeeId: id, companyId: tid }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);

  const worked = await workedDayLabels(session.tenantId, leaveRequests.filter((r) => r.status === "PENDING"), locale);
  const present = attendanceDays.filter((a) => ["ON_TIME", "LATE", "OVERTIME", "EARLY_LEAVE", "LATE_AND_EARLY_LEAVE", "NO_SCHEDULE"].includes(a.status)).length;
  const absent = attendanceDays.filter((a) => a.status === "ABSENT").length;
  const totalLate = attendanceDays.reduce((s, a) => s + a.lateMinutes, 0);
  const totalWorked = attendanceDays.reduce((s, a) => s + a.workedMinutes, 0);

  const [device, canRefer] = await Promise.all([
    db.employeeDevice.findUnique({ where: { activeEmployee: id }, select: { label: true } }),
    canRunInvestigations({ companyId: tid, userId: session.sub, role, email: session.email }),
  ]);

  const tabs = ["overview", "attendance"];
  if (isOwnerOrHr || (isBranchManager && inManagedBranch && false)) tabs.push("documents");
  if (isOwnerOrHr) tabs.push("contracts");
  if (isOwnerOrHr || canApproveLeave || isSelf) tabs.push("leave");
  if (isOwnerOrHr || isBranchManager) tabs.push("training");
  if (isOwnerOrHr || isBranchManager) tabs.push("assets");
  if (isOwnerOrHr || (canManageWarnings && (isBranchManager ? inManagedBranch : true))) tabs.push("warnings");
  if (isOwnerOrHr) tabs.push("payroll");
  if (isOwnerOrHr) tabs.push("onboarding");
  if (isOwnerOrHr) tabs.push("offboarding");
  if (isOwnerOrHr) tabs.push("audit");

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={employee.fullName}
        description={<>{employee.employeeCode} · {employee.jobTitleRef?.title ?? employee.jobTitle ?? "—"}</>}
        icon={PageIcon}
        back={{ href: "/employees", label: t("backToList") }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={employee.status === "ACTIVE" ? "success" : "danger"}>{getStatusLabel(employee.status, locale)}</Badge>
          <Badge variant="outline">{displayEmploymentType(employee.employmentType, locale)}</Badge>
          {biometricAccess.allowed && (
            <Link
              href={"/employees/" + employee.id + "/biometrics"}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
            >
              <Lock className="h-3.5 w-3.5" />
              {face("title")}
            </Link>
          )}
        </div>
      </PageHeader>

      <div className="ba-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{t("branch")}</p><p className="text-sm font-semibold text-foreground">{employee.branch?.name ?? "—"}</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{t("department")}</p><p className="text-sm font-semibold text-foreground">{employee.department?.name ?? "—"}</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{t("phone")}</p><p className="text-sm font-semibold text-foreground">{employee.phone ?? "—"}</p>{whatsappNumber(employee.phone) && <a href={whatsappLink(employee.phone, "")} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-semibold text-[#128C7E] hover:underline">{t("whatsappChat")}</a>}</CardContent></Card>
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{t("email")}</p><p className="text-sm font-semibold text-foreground truncate">{employee.email ?? "—"}</p></CardContent></Card>
      </div>

      {(canRefer || attendanceAccess.allowed) && !isSelf && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-4">
            <div className="min-w-[14rem] flex-1">
              <p className="text-sm font-semibold text-foreground">{t("phoneDevice")}</p>
              <p className="text-xs text-muted-foreground">{device ? t("phoneDeviceSet", { name: device.label ?? "—" }) : t("phoneDeviceNone")}</p>
            </div>
            {device && attendanceAccess.allowed && <form action={resetDeviceAction}><input type="hidden" name="employeeId" value={employee.id} /><button type="submit" className="ba-action ba-action--ghost">{t("phoneDeviceReset")}</button></form>}
            {canRefer && employee.status !== "LEFT" && <Link href={`/hr/investigations?employee=${employee.id}`} className="ba-action ba-action--ghost">{t("referInvestigation")}</Link>}
            {canRefer && <a href={`/print/employee/${employee.id}`} target="_blank" rel="noopener" className="ba-action">{t("filePdf")}</a>}
            {employee.status === "LEFT" && isOwnerOrHr && <form action={returnToWorkAction.bind(null, employee.id)}><button type="submit" className="ba-action ba-action--ghost">{t("returnToWork")}</button></form>}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="overview">{t("tabOverview")}</TabsTrigger>
          <TabsTrigger value="attendance">{t("tabAttendance")}</TabsTrigger>
          {(isOwnerOrHr) && <TabsTrigger value="documents">{t("tabDocuments")}</TabsTrigger>}
          {isOwnerOrHr && <TabsTrigger value="contracts">{t("tabContracts")}</TabsTrigger>}
          {(isOwnerOrHr || canApproveLeave || isSelf) && <TabsTrigger value="leave">{t("tabLeave")}</TabsTrigger>}
          {(isOwnerOrHr || isBranchManager) && <TabsTrigger value="training">{t("tabTraining")}</TabsTrigger>}
          {(isOwnerOrHr || isBranchManager) && <TabsTrigger value="assets">{t("tabAssets")}</TabsTrigger>}
          {(isOwnerOrHr || canManageWarnings) && <TabsTrigger value="warnings">{t("tabWarnings")}</TabsTrigger>}
          {isOwnerOrHr && canViewPayroll && <TabsTrigger value="payroll">{t("tabPayroll")}</TabsTrigger>}
          {isOwnerOrHr && <TabsTrigger value="onboarding">{t("tabOnboarding")}</TabsTrigger>}
          {isOwnerOrHr && <TabsTrigger value="offboarding">{t("tabOffboarding")}</TabsTrigger>}
          {isOwnerOrHr && <TabsTrigger value="audit">{t("tabAudit")}</TabsTrigger>}
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("profileTab")}</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-muted-foreground">{t("employeeCode")}</span> <span className="font-medium">{employee.employeeCode}</span></div>
                <div><span className="text-muted-foreground">{t("fullNameLabel")}</span> <span className="font-medium">{employee.fullName}</span></div>
                {employee.arabicName && <div><span className="text-muted-foreground">{t("arabicNameLabel")}</span> <span className="font-medium">{employee.arabicName}</span></div>}
                <div><span className="text-muted-foreground">{t("phone")}</span> <span className="font-medium">{employee.phone ?? "—"}</span></div>
                <div><span className="text-muted-foreground">{t("email")}</span> <span className="font-medium">{employee.email ?? "—"}</span></div>
                {canViewSensitive && employee.nationalId && <div><span className="text-muted-foreground">{t("nationalIdLabel")}</span> <span className="font-medium">{employee.nationalId}</span></div>}
                <div><span className="text-muted-foreground">{t("branch")}</span> <span className="font-medium">{employee.branch?.name ?? "—"}</span></div>
                <div><span className="text-muted-foreground">{t("department")}</span> <span className="font-medium">{employee.department?.name ?? "—"}</span></div>
                {employee.division && <div><span className="text-muted-foreground">{t("division")}</span> <span className="font-medium">{employee.division.name}</span></div>}
                <div><span className="text-muted-foreground">{t("jobTitleLabel")}</span> <span className="font-medium">{employee.jobTitleRef?.title ?? employee.jobTitle ?? "—"}</span></div>
                <div><span className="text-muted-foreground">{t("employmentTypeLabel")}</span> <span className="font-medium">{displayEmploymentType(employee.employmentType, locale)}</span></div>
                <div>
                  <span className="text-muted-foreground">{t("startDateLabel")}</span>{" "}
                  {workRulesAccess.allowed ? (
                    <form action={saveStartDateAction} className="mt-1 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="employeeId" value={employee.id} />
                      <input type="date" name="startDate" required defaultValue={employee.startDate?.toISOString().slice(0, 10)} aria-label={t("startDateLabel")} dir="ltr" className="h-9 rounded-md border border-input bg-background px-2 text-sm" />
                      <button type="submit" className="ba-action ba-action--ghost">{t(employee.startDateConfirmed ? "saveStartDate" : "confirmStartDate")}</button>
                      {!employee.startDateConfirmed && <span className="basis-full text-xs text-amber-800">{t("startDateAuto")}</span>}
                    </form>
                  ) : <span className="font-medium">{employee.startDate ? new Date(employee.startDate).toLocaleDateString(dateLocale(locale)) : "—"}</span>}
                </div>
                <div><span className="text-muted-foreground">{t("statusLabel")}</span> <span className="font-medium">{getStatusLabel(employee.status, locale)}</span></div>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-foreground">{t("workRulesTitle")}</CardTitle>
              {(employee.canClockAtAnyBranch || isManagerByRole) && (
                <Badge variant="outline" className="w-fit text-[11px]">{t("clocksAtAnyBranch")}</Badge>
              )}
              <p className="text-xs text-muted-foreground">
                {t("workRulesSummary", {
                  hours: effectiveDailyMinutes === null ? "—" : `${Math.floor(effectiveDailyMinutes / 60)}:${String(effectiveDailyMinutes % 60).padStart(2, "0")}`,
                  days: effectiveDaysOff,
                })}
              </p>
            </CardHeader>
            {workRulesAccess.allowed && placementOptions && (
              <CardContent className="border-b border-border pb-4">
                <p className="mb-2 text-sm font-semibold text-foreground">{t("placementTitle")}</p>
                <PlacementCard
                  employeeId={employee.id}
                  branchId={employee.branchId}
                  departmentId={employee.departmentId}
                  divisionId={employee.divisionId}
                  managerId={employee.managerId}
                  {...placementOptions}
                />
              </CardContent>
            )}
            {workRulesAccess.allowed && (
              <CardContent>
                <WorkRulesCard
                  employeeId={employee.id}
                  dailyWorkMinutes={employee.dailyWorkMinutes}
                  weeklyDaysOff={employee.weeklyDaysOff}
                  policyDaysLabel={policyDaysLabel}
                  canClockAtAnyBranch={employee.canClockAtAnyBranch}
                  canEditAnyBranch={attendanceAccess.allowed}
                  attendanceExempt={employee.attendanceExempt}
                  isManagerByRole={isManagerByRole}
                />
              </CardContent>
            )}
          </Card>
        </TabsContent>

        {/* Attendance */}
        <TabsContent value="attendance">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-sm font-semibold text-foreground">{t("monthlySummary")}</CardTitle>
              <a href={`/print/attendance/${id}`} target="_blank" rel="noopener" className="ba-action ba-action--ghost text-xs">{t("attendancePdf")}</a>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 mb-4">
                <div><p className="text-2xl font-bold text-foreground">{present}</p><p className="text-xs text-muted-foreground">{t("presentDays")}</p></div>
                <div><p className="text-2xl font-bold text-foreground">{absent}</p><p className="text-xs text-muted-foreground">{t("absentDays")}</p></div>
                <div><p className="text-2xl font-bold text-foreground">{totalLate}</p><p className="text-xs text-muted-foreground">{t("lateMinutes")}</p></div>
                <div><p className="text-2xl font-bold text-foreground">{Math.floor(totalWorked / 60)}h</p><p className="text-xs text-muted-foreground">{t("workedHours")}</p></div>
              </div>
              <h4 className="text-xs font-semibold text-muted-foreground mb-2">{t("recentPunches")}</h4>
              {punches.length === 0 ? <EmptyState title={t("noPunches")} icon={Clock} /> : (
                <div className="max-h-72 space-y-1.5 overflow-y-auto battend-scroll">
                  {punches.map((p) => (
                    <div key={p.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                       <div><p className="font-medium text-foreground">{displayPunchType(p.type, locale)}</p><p className="text-muted-foreground">{formatDateTime(p.timestamp, "en-US", timeZone)}</p></div>
                      <div className="text-end"><p className="text-muted-foreground">{getStatusLabel(p.source, locale)}</p><p className="text-muted-foreground">{p.insideGeofence ? t("inGeofence") : t("outsideGeofence")}</p></div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Documents */}
        <TabsContent value="documents">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("documentsTitle")}</CardTitle>
                {isOwnerOrHr && (
                  <div className="flex items-center gap-3">
                    <Link href={`/hr/documents/new?employeeId=${employee.id}`} className="text-xs text-brand-accent hover:underline">{tDocs("addDocument")}</Link>
                    <Link href="/hr/documents" className="text-xs text-brand-accent hover:underline">{t("manage")}</Link>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {documents.length === 0 ? <EmptyState title={t("noDocuments")} icon={FileText} /> : (
                <div className="space-y-1.5">
                  {documents.map((d) => (
                    <div key={d.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <Link href={`/hr/documents/${d.id}`} className="font-medium text-foreground hover:underline">{displayDocumentType(d.documentType, locale, d.customName)}</Link>
                        <p className="text-muted-foreground">{d.documentNumber ?? "—"} {d.expiryDate ? `· ${tDocs("expiresLabel", { date: new Date(d.expiryDate).toLocaleDateString(dateLocale(locale)) })}` : ""}</p>
                        {d.attachmentId && <DocumentLink id={d.attachmentId} label={td("view")} />}
                      </div>
                      <Badge variant={d.status === "VALID" ? "default" : d.status === "EXPIRED" ? "destructive" : "outline"} className={d.status === "VALID" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ""}>{getStatusLabel(d.status, locale)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Contracts */}
        <TabsContent value="contracts">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("contractsTitle")}</CardTitle>
                {isOwnerOrHr && (
                  <Link href="/hr/contracts" className="text-xs text-brand-accent hover:underline">{t("manage")}</Link>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {contracts.length === 0 ? <EmptyState title={t("noContracts")} icon={FileText} /> : (
                <div className="space-y-1.5">
                  {contracts.map((c) => (
                    <Link key={c.id} href={`/hr/contracts/${c.id}`} className="flex items-center justify-between rounded-md border border-border/60 bg-card px-3 py-2 text-xs hover:bg-muted/20 transition-colors">
                      <div>
                        <p className="font-medium text-foreground">{c.contractNumber}</p>
                         <p className="text-muted-foreground">{displayContractType(c.contractType, locale)} · <bdi dir="ltr">{new Date(c.startDate).toLocaleDateString(locale)} — {c.endDate ? new Date(c.endDate).toLocaleDateString(locale) : (locale === "ar" ? "مفتوح" : "Open")}</bdi></p>
                      </div>
                      <Badge variant={c.status === "ACTIVE" ? "default" : "outline"} className={c.status === "ACTIVE" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ""}>{getStatusLabel(c.status, locale)}</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Leave */}
        <TabsContent value="leave">
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("leaveBalancesTitle", { year: currentYear })}</CardTitle></CardHeader>
              <CardContent>
                {leaveBalances.length === 0 ? <EmptyState title={t("noLeaveBalances")} icon={CalendarDays} /> : (
                  <div className="space-y-1.5">
                    {leaveBalances.map((lb) => (
                      <div key={lb.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <p className="font-medium text-foreground">{leaveTypeDisplayName(lb.leaveType, isArabic)}</p>
                          <p className="text-muted-foreground">{lb.leaveType.code} · {lb.leaveType.paid ? t("paid") : t("unpaid")}</p>
                        </div>
                        <div className="text-end">
                          <p className="font-medium text-foreground">{lb.remaining}/{lb.openingBalance + lb.accrued} {t("daysLabel")}</p>
                          <p className="text-muted-foreground">{t("usedLabel")} {lb.used} · {t("pendingLabel")} {lb.pending}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("leaveRequestsTitle")}</CardTitle></CardHeader>
              <CardContent>
                {leaveRequests.length === 0 ? <EmptyState title={t("noLeaveRequests")} icon={CalendarDays} /> : (
                  <div className="space-y-1.5">
                    {leaveRequests.map((lr) => (
                      <div key={lr.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <p className="font-medium text-foreground">{leaveTypeDisplayName(lr.leaveType, isArabic)} · {lr.daysCount} {t("daysLabel")}</p>
                          <p className="text-muted-foreground">{formatDayKey(lr.startDate, locale)} — {formatDayKey(lr.endDate, locale)}</p>
                          {lr.reason && <p className="text-muted-foreground truncate max-w-[250px]">{lr.reason}</p>}
                          {lr.attachmentId ? (
                            <DocumentLink id={lr.attachmentId} label={td("view")} />
                          ) : lr.leaveType.requiresDocument ? (
                            <p className="font-medium text-amber-700">{td("missing")}</p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={lr.status === "APPROVED" ? "default" : lr.status === "REJECTED" ? "destructive" : lr.status === "PENDING" ? "outline" : "outline"} className={lr.status === "APPROVED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ""}>{getStatusLabel(lr.status, locale)}</Badge>
                          {canApproveLeave && lr.status === "PENDING" && (
                            <div className="flex gap-1">
                              <ApproveLeaveButton id={lr.id} worked={worked.get(lr.id) ?? null} />
                              <form action={async () => { "use server"; await rejectLeaveRequestAction(lr.id); }}>
                                <button type="submit" className="rounded border border-destructive/30 px-1.5 py-0.5 text-xs text-destructive hover:bg-destructive/5">{tA("reject")}</button>
                              </form>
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
        </TabsContent>

        {/* Training */}
        <TabsContent value="training">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("trainingAssignmentsTitle")}</CardTitle></CardHeader>
            <CardContent>
              {trainingAssignments.length === 0 ? <EmptyState title={t("noTrainingAssignments")} icon={GraduationCap} /> : (
                <div className="space-y-1.5">
                  {trainingAssignments.map((ta) => (
                    <div key={ta.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-foreground">{ta.course?.title ?? "—"}</p>
                        <p className="text-muted-foreground">{t("scoreLabel")} {ta.score ?? "—"}</p>
                      </div>
                      <Badge variant={ta.status === "COMPLETED" ? "default" : ta.status === "OVERDUE" ? "destructive" : "outline"} className={ta.status === "COMPLETED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ""}>{getStatusLabel(ta.status, locale)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Assets */}
        <TabsContent value="assets">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("assignedAssetsTitle")}</CardTitle></CardHeader>
            <CardContent>
              {assetAssignments.length === 0 ? <EmptyState title={t("noAssetsAssigned")} icon={Package} /> : (
                <div className="space-y-1.5">
                  {assetAssignments.map((aa) => (
                    <div key={aa.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-foreground">{aa.asset?.name ?? "—"}</p>
                        <p className="text-muted-foreground">{aa.asset?.code ?? "—"} · {aa.asset?.type ?? "—"}</p>
                      </div>
                      <Badge variant={aa.status === "ASSIGNED" ? "default" : "outline"}>{getStatusLabel(aa.status, locale)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Warnings */}
        <TabsContent value="warnings">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("warningsTitle")}</CardTitle></CardHeader>
            <CardContent>
              {warnings.length === 0 ? <EmptyState title={t("noWarnings")} icon={AlertTriangle} /> : (
                <div className="space-y-1.5">
                  {warnings.map((w) => (
                    <div key={w.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                         <p className="font-medium text-foreground">{displayWarningType(w.type, locale)}</p>
                        <p className="text-muted-foreground">{w.reason} · {new Date(w.date).toLocaleDateString(dateLocale(locale))}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge variant={w.severity === "CRITICAL" || w.severity === "HIGH" ? "destructive" : "outline"}>{getStatusLabel(w.severity, locale)}</Badge>
                        <Badge variant="outline">{getStatusLabel(w.status, locale)}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Payroll */}
        <TabsContent value="payroll">
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold text-foreground">{t("payrollProfileTitle")}</CardTitle>
                  {isOwnerOrHr && <Link href="/hr/payroll-profiles" className="text-xs text-brand-accent hover:underline">{t("manage")}</Link>}
                </div>
              </CardHeader>
              <CardContent>
                {!payrollProfile ? <EmptyState title={t("noPayrollProfile")} icon={Wallet} /> : (
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div><span className="text-muted-foreground">{t("baseSalary")}</span> <span className="font-medium">{payrollProfile.baseSalary ? formatMoney(payrollProfile.baseSalary, payrollProfile.currency, locale) : ""}</span></div>
                    <div><span className="text-muted-foreground">{t("salaryType")}</span> <span className="font-medium">{payrollProfile.salaryType}</span></div>
                     <div><span className="text-muted-foreground">{t("paymentMethod")}</span> <span className="font-medium">{payrollProfile.paymentMethod ? displayPaymentMethod(payrollProfile.paymentMethod, locale) : "—"}</span></div>
                    <div><span className="text-muted-foreground">{t("overtimeRate")}</span> <span className="font-medium">{payrollProfile.overtimeRateMultiplier}x</span></div>
                    {payrollProfile.dailyRate && <div><span className="text-muted-foreground">{t("dailyRate")}</span> <span className="font-medium">{formatMoney(payrollProfile.dailyRate, payrollProfile.currency, locale)}</span></div>}
                    {payrollProfile.hourlyRate && <div><span className="text-muted-foreground">{t("hourlyRate")}</span> <span className="font-medium">{formatMoney(payrollProfile.hourlyRate, payrollProfile.currency, locale)}</span></div>}
                    <div><span className="text-muted-foreground">{t("statusLabel")}</span> <Badge variant={payrollProfile.active ? "default" : "outline"} className={payrollProfile.active ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ""}>{payrollProfile.active ? t("active") : t("inactive")}</Badge></div>
                  </div>
                )}
              </CardContent>
            </Card>

            {recentPayrollLines.length > 0 && (
              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("recentPayrollLines")}</CardTitle></CardHeader>
                <CardContent>
                  <div className="space-y-1.5">
                    {recentPayrollLines.map((line) => (
                      <div key={line.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <p className="font-medium text-foreground">{line.payrollRun.month}/{line.payrollRun.year}</p>
                          <p className="text-muted-foreground">{t("baseShort")}: {formatNumber(line.baseSalary)} {t("currencyLabel")} · {t("netShort")}: {formatNumber(line.netAmount)} {t("currencyLabel")}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <a href={`/print/payslip/${line.id}`} target="_blank" rel="noopener" className="text-xs text-primary hover:underline">PDF</a>
                          <Badge variant="outline" className="text-xs">{getStatusLabel(line.payrollRun.status, locale)}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {recentAdjustments.length > 0 && (
              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("recentAdjustments")}</CardTitle></CardHeader>
                <CardContent>
                  <div className="space-y-1.5">
                    {recentAdjustments.map((adj) => (
                      <div key={adj.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                           <p className="font-medium text-foreground">{getStatusLabel(adj.type, locale)} — {formatNumber(adj.amount)} {t("currencyLabel")}</p>
                          <p className="text-muted-foreground truncate max-w-[300px]">{adj.reason ?? t("noReason")}</p>
                        </div>
                        <Badge variant={adj.status === "APPROVED" ? "default" : adj.status === "REJECTED" ? "destructive" : "outline"} className={adj.status === "APPROVED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ""}>{getStatusLabel(adj.status, locale)}</Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* Onboarding */}
        <TabsContent value="onboarding">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("onboardingTasks")}</CardTitle>
                {isOwnerOrHr && <Link href="/hr/onboarding" className="text-xs text-brand-accent hover:underline">{t("manage")}</Link>}
              </div>
            </CardHeader>
            <CardContent>
              {onboardingTasks.length === 0 ? <EmptyState title={t("noOnboardingTasks")} icon={UserPlus} /> : (
                <div className="space-y-1.5">
                  {onboardingTasks.map((ot) => (
                    <div key={ot.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-foreground">{ot.title}</p>
                        {ot.description && <p className="text-muted-foreground truncate max-w-[250px]">{ot.description}</p>}
                      </div>
                      <Badge variant={ot.status === "COMPLETED" ? "default" : ot.status === "CANCELLED" ? "outline" : "outline"} className={ot.status === "COMPLETED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ot.status === "IN_PROGRESS" ? "bg-amber-50 text-amber-700 border-amber-200" : ""}>{getStatusLabel(ot.status, locale)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Offboarding */}
        <TabsContent value="offboarding">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("offboardingTasks")}</CardTitle>
                {isOwnerOrHr && <Link href="/hr/offboarding" className="text-xs text-brand-accent hover:underline">{t("manage")}</Link>}
              </div>
            </CardHeader>
            <CardContent>
              {offboardingTasks.length === 0 ? <EmptyState title={t("noOffboardingTasks")} icon={UserMinus} /> : (
                <div className="space-y-1.5">
                  {offboardingTasks.map((oft) => (
                    <div key={oft.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-foreground">{oft.title}</p>
                        {oft.description && <p className="text-muted-foreground truncate max-w-[250px]">{oft.description}</p>}
                      </div>
                      <Badge variant={oft.status === "COMPLETED" ? "default" : "outline"} className={oft.status === "COMPLETED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : oft.status === "IN_PROGRESS" ? "bg-amber-50 text-amber-700 border-amber-200" : ""}>{getStatusLabel(oft.status, locale)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Audit */}
        <TabsContent value="audit">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("auditLog")}</CardTitle></CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? <EmptyState title={t("noAuditEntries")} icon={ScrollText} /> : (
                <div className="max-h-96 space-y-1.5 overflow-y-auto battend-scroll">
                  {auditLogs.map((al) => (
                    <div key={al.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                         <p className="font-medium text-foreground">{displayAuditAction(al.action, locale)}</p>
                        <p className="text-muted-foreground">{al.actorEmail} · {formatDateTime(al.createdAt, "en-US", timeZone)}</p>
                      </div>
                      {al.reason && <span className="text-muted-foreground truncate max-w-[200px]">{al.reason}</span>}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
