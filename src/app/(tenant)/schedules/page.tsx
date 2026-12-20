/** /schedules */
import { getStatusLabel } from "@/lib/status-labels";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { CalendarClock, PartyPopper, Plus } from "lucide-react";
import { ScheduleForm } from "./ScheduleForm";
import { DeleteScheduleButton } from "./DeleteScheduleButton";
import { DateNavigator } from "./DateNavigator";
import { getTranslations, getLocale } from "next-intl/server";
import { getManagedBranchIds } from "@/lib/hr/permissions";
import { TimeRange } from "@/components/LtrValue";
import { addDaysYmd, dayKeyFromYmd, formatDayKey, formatTenantTime, isYmd, tenantYmd } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export const dynamic = "force-dynamic";

export default async function SchedulesPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const statusLocale = await getLocale();
  const t = await getTranslations("schedules");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return null;
  if (session.role === "EMPLOYEE") return null;
  const params = await searchParams;
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const dayStr = params.date && isYmd(params.date) ? params.date : tenantYmd(new Date(), timeZone);
  const date = dayKeyFromYmd(dayStr);
  const next = dayKeyFromYmd(addDaysYmd(dayStr, 1));

  const isBranchManager = session.role === "BRANCH_MANAGER";
  const canManage = !isBranchManager || session.role === "BRANCH_MANAGER";
  const managedBranchIds = isBranchManager ? await getManagedBranchIds(session.sub, session.tenantId) : [];

  const scheduleWhere: any = { companyId: session.tenantId, date: { gte: date, lt: next } };
  if (isBranchManager) scheduleWhere.branchId = { in: managedBranchIds };

  const branchWhere: any = { companyId: session.tenantId, deletedAt: null };
  if (isBranchManager) branchWhere.id = { in: managedBranchIds };

  const empWhere: any = { companyId: session.tenantId, deletedAt: null };
  if (isBranchManager) empWhere.branchId = { in: managedBranchIds };

  const [schedules, branches, employees, policies, holiday] = await Promise.all([
    db.schedule.findMany({
      where: scheduleWhere,
      include: { employee: true, branch: true, shiftPolicy: true },
      orderBy: { expectedStart: "asc" },
    }),
    db.branch.findMany({ where: branchWhere }),
    db.employee.findMany({ where: empWhere, orderBy: { fullName: "asc" } }),
    db.shiftPolicy.findMany({ where: { companyId: session.tenantId } }),
    db.publicHoliday.findFirst({ where: { companyId: session.tenantId, date } }),
  ]);

  const prevDay = addDaysYmd(dayStr, -1);
  const nextDay = addDaysYmd(dayStr, 1);

  function formatTime(d: Date | null) {
    if (!d) return "—";
    return formatTenantTime(d, timeZone);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-lg font-bold text-foreground">{t("title")}</h1><p className="text-sm text-muted-foreground">{t("count", { count: schedules.length, date: formatDayKey(date, "en-US", { year: "numeric", month: "numeric", day: "numeric" }) })}</p></div>
        {!isBranchManager && <Link href="/schedules/bulk" className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"><Plus className="h-3.5 w-3.5" /> {t("bulkGenerate")}</Link>}
      </div>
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
      <Card className="border-border p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("addSingleSchedule")}</h2>
        <ScheduleForm branches={branches} employees={employees} policies={policies} />
      </Card>
      <Card className="border-border">
        {schedules.length === 0 ? <EmptyState title={t("noSchedulesForDay")} icon={CalendarClock} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-xs text-muted-foreground">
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
                  <tr key={s.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3"><Link href={`/employees/${s.employeeId}`} className="font-medium text-foreground hover:text-brand-accent">{s.employee?.fullName}</Link><p className="text-xs text-muted-foreground">{s.employee?.employeeCode}</p></td>
                    <td className="px-4 py-3 text-muted-foreground">{s.branch?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{s.shiftPolicy?.name ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground"><TimeRange start={formatTime(s.expectedStart)} end={formatTime(s.expectedEnd)} /></td>
                    <td className="px-4 py-3"><Badge variant="outline" className="text-xs">{getStatusLabel(s.status, statusLocale)}</Badge></td>
                    {canManage && (
                      <td className="px-4 py-3">
                        <DeleteScheduleButton scheduleId={s.id} />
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
