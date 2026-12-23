/** /live — Live attendance feed for today. */
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { getStatusLabel } from "@/lib/status-labels";
import { shiftFlag } from "@/lib/attendance/shift-flags";
import { db } from "@/lib/db";
import { recordAbsencesSoon } from "@/lib/attendance/record-absences";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Activity, CalendarClock, LogOut, MapPinOff, Radio, Timer, UserCheck, UserX } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { formatDateTime } from "@/lib/utils";
import { getTenantTimeZone } from "@/lib/auth/tenant";
import { addDaysYmd, dayKeyFromYmd, formatTenantTime, tenantToday } from "@/lib/time/tenant-time";
import { getTranslations, getLocale } from "next-intl/server";
import { employeeDisplayName } from "@/lib/employee-display";
import { displayPunchType } from "@/lib/locale-display";
import { Plane } from "lucide-react";
import { RecordPunchForm } from "./RecordPunchForm";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

type StoredTrust = {
  score: number;
  riskLevel: string;
  decision: string;
};

function parseStoredTrust(deviceInfo: string | null): StoredTrust | null {
  if (!deviceInfo) return null;
  try {
    const value = JSON.parse(deviceInfo) as { trust?: Partial<StoredTrust> };
    if (!value.trust || typeof value.trust.score !== "number") return null;
    return {
      score: value.trust.score,
      riskLevel: String(value.trust.riskLevel ?? "UNKNOWN"),
      decision: String(value.trust.decision ?? "UNKNOWN"),
    };
  } catch {
    return null;
  }
}

function trustRiskLabel(riskLevel: string, isArabic: boolean) {
  if (!isArabic) return riskLevel;
  if (riskLevel === "LOW") return "موثوق";
  if (riskLevel === "MEDIUM") return "يحتاج مراجعة";
  if (riskLevel === "HIGH") return "مشكوك فيه";
  if (riskLevel === "CRITICAL") return "مرفوض غالبًا";
  return "غير متاح";
}

function trustBadgeClass(riskLevel: string) {
  if (riskLevel === "LOW") return "bg-brand-success/10 text-brand-success border-transparent";
  if (riskLevel === "MEDIUM") return "border-amber-600/25 bg-amber-50 text-amber-900";
  if (riskLevel === "HIGH") return "bg-orange-100 text-orange-800 border-transparent";
  if (riskLevel === "CRITICAL") return "bg-destructive/10 text-destructive border-transparent";
  return "";
}

export default async function LivePage() {
  const t = await getTranslations("live");
  const locale = await getLocale();
  const isArabic = locale === "ar";
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const timeZone = await getTenantTimeZone(session.tenantId);
  recordAbsencesSoon(session.tenantId);

  // Resolve the exact dataset scopes for this permission. This supports custom
  // roles and Branch/Department/Self IAM assignments without ever loading the
  // full tenant dataset and filtering it in the browser.
  const scopes = await getPermissionAccessScopes({
    companyId: session.tenantId,
    userId: session.sub,
    legacyRole: session.role,
    permission: "attendance.team.view",
  });

  const scopedOr: any[] = [];
  if (scopes.branchIds.length > 0) scopedOr.push({ branchId: { in: scopes.branchIds } });
  if (scopes.departmentIds.length > 0) scopedOr.push({ employee: { departmentId: { in: scopes.departmentIds } } });
  if (scopes.divisionIds?.length) scopedOr.push({ employee: { divisionId: { in: scopes.divisionIds } } });
  if (scopes.employeeIds?.length) scopedOr.push({ employeeId: { in: scopes.employeeIds } });
  if (scopes.self) scopedOr.push({ employee: { userId: session.sub } });
  if (!scopes.tenant && scopedOr.length === 0) return <NoAccess />;
  const accessFilter: any = scopes.tenant ? {} : { OR: scopedOr, ...(scopes.superiorIds?.length ? { NOT: { employeeId: { in: scopes.superiorIds } } } : {}) };

  // Today is the tenant's calendar date; punches are instants in its local day.
  // Yesterday's shifts still running (a 22:00–06:00 night shift) count as live too.
  const now = new Date();
  const { ymd: todayYmd, key: today, bounds: todayBounds } = tenantToday(timeZone, now);
  const yesterday = dayKeyFromYmd(addDaysYmd(todayYmd, -1));

  const [punches, attendance, scheduledToday] = await Promise.all([
    db.punch.findMany({
      where: { companyId: session.tenantId, timestamp: { gte: todayBounds.start, lt: todayBounds.end }, ...accessFilter },
      include: { employee: true, branch: true, trustAssessment: true },
      orderBy: { timestamp: "desc" },
      take: 100,
    }),
    db.attendanceDay.findMany({
      where: {
        companyId: session.tenantId,
        ...accessFilter,
        AND: [{ OR: [{ date: today }, { date: yesterday, scheduledEnd: { gt: now } }, { date: yesterday, scheduleId: null, actualClockOut: null, actualClockIn: { gte: new Date(now.getTime() - 16 * 3_600_000) } }] }],
      },
      include: { employee: true, branch: true },
    }),
    // Planned shifts for today (and last night's still running), whether or
    // not anyone has punched yet — attendance days only exist after a punch.
    db.schedule.findMany({
      where: {
        companyId: session.tenantId,
        status: "SCHEDULED",
        ...accessFilter,
        AND: [{ OR: [{ date: today }, { date: yesterday, expectedEnd: { gt: now } }] }],
      },
      select: { employeeId: true },
    }),
  ]);

  // Managers can record a clock-in/out for an employee in their approval scope
  // (e.g. sent to another branch). Never for themselves.
  const approveScopes = await getPermissionAccessScopes({
    companyId: session.tenantId,
    userId: session.sub,
    legacyRole: session.role,
    permission: "attendance.approve",
  });
  const canRecord = hasTeamAccess(approveScopes);
  const [recordEmployees, recordBranches] = canRecord
    ? await Promise.all([
        db.employee.findMany({
          where: {
            companyId: session.tenantId,
            deletedAt: null,
            status: "ACTIVE",
            NOT: { userId: session.sub },
            ...teamEmployeeScopeWhere(approveScopes),
          },
          select: { id: true, fullName: true, arabicName: true, employeeCode: true, branchId: true },
          orderBy: { fullName: "asc" },
          take: 5000,
        }),
        db.branch.findMany({ where: { companyId: session.tenantId, deletedAt: null, status: "ACTIVE" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      ])
    : [[], []];

  const offPlan = attendance.flatMap((a) => { const flag = a.actualClockIn && shiftFlag(a); return flag ? [{ ...a, flag }] : []; });
  const stats = {
    scheduled: new Set(scheduledToday.map((s) => s.employeeId)).size,
    // Anyone who clocked in today counts as present, including work on a day
    // off, a public holiday, or with no shift planned.
    present: attendance.filter((a) =>
      ["ON_TIME", "LATE", "OVERTIME", "EARLY_LEAVE", "LATE_AND_EARLY_LEAVE", "REST_DAY_WORK", "HOLIDAY_WORK", "NO_SCHEDULE"].includes(a.status),
    ).length,
    absent: attendance.filter((a) => a.status === "ABSENT").length,
    late: attendance.filter((a) => a.status === "LATE" || a.status === "LATE_AND_EARLY_LEAVE").length,
    missingClockOut: attendance.filter((a) => a.status === "MISSING_CLOCK_OUT").length,
    outsideGeofence: attendance.filter((a) => a.status === "OUTSIDE_GEOFENCE").length,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={
          <span className="inline-flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75 motion-safe:animate-ping"></span>
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
            </span>
            {t("title")}
          </span>
        }
        description={formatDateTime(new Date(), "en-US", timeZone)}
        icon={Radio}
      />

      <StatGrid columns={6}>
        <StatCard label={t("scheduled")} value={stats.scheduled} icon={CalendarClock} />
        <StatCard label={t("present")} value={stats.present} icon={UserCheck} tone="success" />
        <StatCard label={t("late")} value={stats.late} icon={Timer} tone="warning" highlight={stats.late > 0} />
        <StatCard label={t("absent")} value={stats.absent} icon={UserX} tone="danger" />
        <StatCard label={t("missingOut")} value={stats.missingClockOut} icon={LogOut} tone="neutral" />
        <StatCard label={t("outsideGeo")} value={stats.outsideGeofence} icon={MapPinOff} tone="info" />
      </StatGrid>

      {canRecord && recordEmployees.length > 0 && (
        <Card className="border-border">
          <details className="group">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="block text-sm font-semibold text-foreground">{t("recordTitle")}</span>
                <span className="block text-xs text-muted-foreground">{t("recordDesc")}</span>
              </span>
              <span className="text-xs text-brand-accent group-open:hidden">{t("recordOpen")}</span>
            </summary>
            <div className="border-t border-border px-4 py-4">
              <RecordPunchForm
                employees={recordEmployees.map((e) => ({ id: e.id, name: employeeDisplayName(e, locale), code: e.employeeCode, branchId: e.branchId }))}
                branches={recordBranches}
              />
            </div>
          </details>
        </Card>
      )}

      {offPlan.length > 0 && (
        <Card className="border-amber-300/70">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">{t("offPlanTitle", { count: offPlan.length })}</h2>
            <p className="text-xs text-muted-foreground">{t("offPlanHint")}</p>
          </div>
          <ul className="divide-y divide-border/60">
            {offPlan.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                <span className="font-medium text-foreground">{employeeDisplayName(a.employee, locale)}</span>
                <span className="text-muted-foreground">
                  <span className="font-semibold text-amber-800 dark:text-amber-200">{t(a.flag === "NO_SHIFT" ? "noShift" : "outsideShift")}</span>
                  {isArabic ? "، " : ", "}{t("cameAt", { time: formatTenantTime(a.actualClockIn!, timeZone) })}
                  {a.actualClockOut && <>{isArabic ? "، " : ", "}{t("leftAt", { time: formatTenantTime(a.actualClockOut, timeZone) })}</>}
                  {a.scheduledStart && a.scheduledEnd && <>{isArabic ? "، " : ", "}{t("shiftWas", { start: formatTenantTime(a.scheduledStart, timeZone), end: formatTenantTime(a.scheduledEnd, timeZone) })}</>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="border-border">
        <div className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">{t("recentPunchesToday")}</div>
        {punches.length === 0 ? <EmptyState title={t("noPunchesToday")} icon={Activity} /> : (
          <div className="ba-table-wrap">
            <table className="ba-table">
              <thead>
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">{t("time")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("employee")}</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium sm:table-cell">{t("branch")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("action")}</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium sm:table-cell">{t("source")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("geofence")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{isArabic ? "الثقة" : "Trust"}</th>
                </tr>
              </thead>
              <tbody>
                {punches.map((p) => {
                  const trust = p.trustAssessment
                    ? { score: p.trustAssessment.score, riskLevel: p.trustAssessment.riskLevel, decision: p.trustAssessment.decision }
                    : parseStoredTrust(p.deviceInfo);
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{formatTenantTime(p.timestamp, timeZone)}</td>
                      <td className="px-4 py-2.5"><p className="font-medium text-foreground">{employeeDisplayName(p.employee, locale)}</p><p className="text-xs text-muted-foreground">{p.employee?.employeeCode}</p></td>
                      <td className="hidden px-4 py-2.5 text-muted-foreground sm:table-cell">{p.branch?.name ?? "—"}</td>
                      <td className="px-4 py-2.5"><Badge variant="outline" className="text-xs">{displayPunchType(p.type, locale)}</Badge></td>
                      <td className="hidden px-4 py-2.5 text-xs text-muted-foreground sm:table-cell">{getStatusLabel(p.source, locale)}{p.missionId && <span className="ms-1 inline-flex items-center gap-0.5 text-brand-accent"><Plane className="h-3 w-3" />{t("onMission")}</span>}</td>
                      <td className="px-4 py-2.5">
                        {p.insideGeofence ? (
                          <Badge variant="outline" className="text-xs bg-brand-success/10 text-brand-success border-transparent">{t("inside")}</Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs bg-amber-100 text-amber-800 border-transparent">
                            {t("metersAway", { distance: p.distanceMeters ?? 0})}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {trust ? (
                          <Badge variant="outline" className={`text-xs ${trustBadgeClass(trust.riskLevel)}`} title={trust.decision}>
                            <bdi dir="ltr">{trust.score}/100</bdi> · {trustRiskLabel(trust.riskLevel, isArabic)}
                          </Badge>
                        ) : <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
