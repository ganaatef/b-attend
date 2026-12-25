/** /schedules */
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { getStatusLabel } from "@/lib/status-labels";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { CalendarClock, PartyPopper, Plus, Repeat } from "lucide-react";
import { ScheduleForm } from "./ScheduleForm";
import { DeleteScheduleButton } from "./DeleteScheduleButton";
import { DateNavigator } from "./DateNavigator";
import { getTranslations, getLocale } from "next-intl/server";
import { scheduleScopeWhere, scheduleInScope, scheduleEmployeeSelect, scheduleBranchSelect, schedulePolicySelect } from "@/lib/schedules/web-scope";
import { TimeRange } from "@/components/LtrValue";
import { addDaysYmd, dayKeyFromYmd, formatDayKey, formatTenantTime, isYmd, tenantYmd } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarClock as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function SchedulesPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const statusLocale = await getLocale();
  const t = await getTranslations("schedules");
  const tSwaps = await getTranslations("shiftSwaps");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const [viewScope, manageScope] = await Promise.all([
    getPermissionAccessScopes({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "schedules.team.view" }),
    getPermissionAccessScopes({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "schedules.manage" }),
  ]);
  if (!hasTeamAccess(viewScope)) return <NoAccess />;
  const canManage = hasTeamAccess(manageScope);
  const params = await searchParams;
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const dayStr = params.date && isYmd(params.date) ? params.date : tenantYmd(new Date(), timeZone);
  const date = dayKeyFromYmd(dayStr);
  // Avoid disclosing company-wide pending counts to scoped managers.
  const pendingSwaps = manageScope.tenant ? await db.shiftSwapRequest.count({ where: { companyId: session.tenantId, status: "PENDING_MANAGER" } }) : 0;
  const next = dayKeyFromYmd(addDaysYmd(dayStr, 1));
  const companyId = session.tenantId;
  const [schedules, employees, policies, holiday] = await Promise.all([
    db.schedule.findMany({
      where: { AND: [scheduleScopeWhere(companyId, viewScope), { date: { gte: date, lt: next } }] },
      select: { id: true, employeeId: true, branchId: true, expectedStart: true, expectedEnd: true, status: true,
        employee: { select: { id: true, fullName: true, employeeCode: true, branchId: true, departmentId: true, divisionId: true } },
        branch: { select: { name: true } }, shiftPolicy: { select: { name: true } } },
      orderBy: { expectedStart: "asc" },
    }),
    canManage ? db.employee.findMany({ where: { AND: [{ companyId, deletedAt: null }, teamEmployeeScopeWhere(viewScope), teamEmployeeScopeWhere(manageScope)] }, select: scheduleEmployeeSelect, orderBy: { fullName: "asc" } }) : Promise.resolve([]),
    canManage ? db.shiftPolicy.findMany({ where: { companyId }, select: schedulePolicySelect }) : Promise.resolve([]),
    db.publicHoliday.findFirst({ where: { companyId, date } }),
  ]);
  const branchIds = [...new Set(employees.flatMap(e => e.branchId ? [e.branchId] : []))];
  const branches = canManage ? await db.branch.findMany({ where: { companyId, deletedAt: null, id: { in: branchIds } }, select: scheduleBranchSelect }) : [];
  const prevDay = addDaysYmd(dayStr, -1);
  const nextDay = addDaysYmd(dayStr, 1);

  function formatTime(d: Date | null) {
    if (!d) return "—";
    return formatTenantTime(d, timeZone);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={<>{t("count", { count: schedules.length, date: formatDayKey(date, "en-US", { year: "numeric", month: "numeric", day: "numeric" }) })}</>}
        icon={PageIcon}
        actions={
          <>
            {canManage && <Link href="/schedules/swaps" className="ba-action"><Repeat className="h-3.5 w-3.5" /> {tSwaps("linkLabel")}{pendingSwaps > 0 ? <span className="ms-1 rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">{pendingSwaps}</span> : null}</Link>}
            {canManage && <Link href="/schedules/bulk" className="ba-action"><Plus className="h-3.5 w-3.5" /> {t("bulkGenerate")}</Link>}
          </>
        }
      />
      <div className="flex items-center gap-2">
        <Link href={`/schedules?date=${prevDay}`} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted">{t("previousDay")}</Link>
        <DateNavigator defaultValue={dayStr} />
        <Link href={`/schedules?date=${nextDay}`} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted">{t("nextDay")}</Link>
      </div>
      {holiday && (
        <div className="flex items-start gap-3 rounded-xl border border-violet-300/60 bg-violet-50/60 p-3 text-sm dark:border-violet-500/30 dark:bg-violet-500/10">
          <PartyPopper className="mt-0.5 h-4 w-4 shrink-0 text-violet-700 dark:text-violet-300" />
          <div>
            <p className="font-medium text-foreground">{t("publicHolidayBanner", { name: statusLocale === "ar" ? (holiday.nameAr || holiday.name) : holiday.name })}</p>
            <p className="text-xs text-muted-foreground">{holiday.estimated ? t("publicHolidayEstimated") : t("publicHolidayHint")}</p>
          </div>
        </div>
      )}
      {canManage && <Card className="border-border p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("addSingleSchedule")}</h2>
        <ScheduleForm branches={branches} employees={employees} policies={policies} />
      </Card>}
      <Card className="border-border">
        {schedules.length === 0 ? <EmptyState title={t("noSchedulesForDay")} icon={CalendarClock} /> : (
          <div className="ba-table-wrap">
            <table className="ba-table">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("employee")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("branch")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("shift")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("expected")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                  {canManage && <th className="px-4 py-3 text-start font-medium"></th>}
                </tr>
              </thead>
              <tbody>
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3"><Link href={`/employees/${s.employeeId}`} className="font-medium text-foreground hover:text-brand-accent">{s.employee?.fullName}</Link><p className="text-xs text-muted-foreground">{s.employee?.employeeCode}</p></td>
                    <td className="px-4 py-3 text-muted-foreground">{s.branch?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{s.shiftPolicy?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground"><TimeRange start={formatTime(s.expectedStart)} end={formatTime(s.expectedEnd)} /></td>
                    <td className="px-4 py-3"><Badge variant="outline" className="text-xs">{getStatusLabel(s.status, statusLocale)}</Badge></td>
                    {canManage && (
                      <td className="px-4 py-3">
                        {s.employee && scheduleInScope(manageScope, s.employee, s.branchId) && <DeleteScheduleButton scheduleId={s.id} />}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
