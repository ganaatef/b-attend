/** /today — employee dashboard */
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Clock, LogIn, LogOut, ClipboardList, CheckSquare, CalendarClock, MapPin, CalendarDays } from "lucide-react";
import { CalendarCheck, CalendarX, Timer } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { Aurora } from "@/components/marketing/Aurora";
import { getTranslations, getLocale } from "next-intl/server";
import { employeeDisplayName } from "@/lib/employee-display";
import { displayPunchType } from "@/lib/locale-display";
import { TimeRange, Duration } from "@/components/LtrValue";
import { resolveClockContext } from "@/lib/attendance/clock-context";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { addDaysYmd, dayKeyFromYmd, formatDayKey, formatTenantDate, formatTenantTime, monthRangeYmd, tenantYmd } from "@/lib/time/tenant-time";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;
  const t = await getTranslations("today");
  const locale = await getLocale();
  const dateLocale = locale === "ar" ? "ar-EG" : "en-US";
  const user = await db.user.findUnique({ where: { id: session.sub }, include: { employee: { include: { branch: true } } } });
  const employee = user?.employee;

  // "Today" is the tenant's calendar date; the shift shown is the one the next
  // punch belongs to (a night shift that started yesterday included).
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const now = new Date();
  const todayYmd = tenantYmd(now, timeZone);
  const today = dayKeyFromYmd(todayYmd);
  const monthStart = dayKeyFromYmd(monthRangeYmd(todayYmd).start);
  const nextWeek = dayKeyFromYmd(addDaysYmd(todayYmd, 7));

  let schedule: any = null, attendanceMonth: any[] = [], pendingRequests: any[] = [], nextSchedule: any = null;
  let lastPunch: { type: string; timestamp: Date } | null = null;
  let nextAction: "CLOCK_IN" | "CLOCK_OUT" = "CLOCK_IN";
  if (employee) {
    let clock;
    [clock, attendanceMonth, pendingRequests, nextSchedule] = await Promise.all([
      resolveClockContext({ companyId: session.tenantId, employeeId: employee.id, now, timeZone }),
      db.attendanceDay.findMany({ where: { employeeId: employee.id, date: { gte: monthStart } }, orderBy: { date: "desc" } }),
      db.approvalRequest.findMany({ where: { employeeId: employee.id, status: "PENDING" } }),
      db.schedule.findFirst({ where: { companyId: session.tenantId, employeeId: employee.id, date: { gt: today, lt: nextWeek } }, include: { shiftPolicy: true, branch: true }, orderBy: { date: "asc" } }),
    ]);
    nextAction = clock.onTheClock ? "CLOCK_OUT" : "CLOCK_IN";
    lastPunch = clock.lastPunch;
    const target = clock.forType(nextAction).schedule;
    schedule = target
      ? { ...target, branch: target.branchId ? await db.branch.findFirst({ where: { id: target.branchId, companyId: session.tenantId } }) : null }
      : null;
  }

  if (!employee) {
    return <EmptyState title={t("noEmployeeTitle")} description={t("noEmployeeDesc")} icon={Clock} />;
  }

  const present = attendanceMonth.filter((a) => ["ON_TIME", "LATE", "OVERTIME", "EARLY_LEAVE", "LATE_AND_EARLY_LEAVE", "NO_SCHEDULE"].includes(a.status)).length;
  const absent = attendanceMonth.filter((a) => a.status === "ABSENT").length;
  const totalLate = attendanceMonth.reduce((s, a) => s + a.lateMinutes, 0);
  const totalWorked = attendanceMonth.reduce((s, a) => s + a.workedMinutes, 0);

  function formatTime(d: Date | null) {
    if (!d) return "—";
    return formatTenantTime(d, timeZone);
  }

  function calcMins(start: Date | null, end: Date | null) {
    if (!start || !end) return 0;
    const s = new Date(start); const e = new Date(end);
    let mins = Math.round((e.getTime() - s.getTime()) / 60000);
    if (mins <= 0) mins += 24 * 60;
    return mins;
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="ba-ink ba-enter relative isolate overflow-hidden rounded-2xl px-5 py-6 text-center shadow-[0_24px_48px_-28px_rgba(11,37,69,0.7)]">
        <Aurora still grid={false} />
        <div className="relative z-10">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1e88e5] to-[#22d3ee] text-xl font-bold text-white shadow-[0_12px_30px_-10px_rgba(34,211,238,0.7)] ring-4 ring-white/10">{employeeDisplayName(employee, locale).charAt(0).toUpperCase()}</div>
          <h1 className="text-xl font-bold text-white">{t("hi", { name: employeeDisplayName(employee, locale).split(" ")[0] })}</h1>
          <p className="mt-1 text-sm text-slate-300">{employee.jobTitle ?? ""} · {employee.branch?.name ?? t("noBranch")}</p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-4">
          <p className="text-xs text-muted-foreground">{formatTenantDate(now, timeZone, dateLocale, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
          {schedule ? (
            <div className="mt-2 space-y-1">
              <p className="text-sm font-medium text-foreground">{t("todaysShift", { shift: schedule.shiftPolicy?.name ?? "" })}</p>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                <TimeRange start={formatTime(schedule.expectedStart)} end={formatTime(schedule.expectedEnd)} />
                {calcMins(schedule.expectedStart, schedule.expectedEnd) > 0 && (
                  <span className="text-xs">(<Duration minutes={calcMins(schedule.expectedStart, schedule.expectedEnd)} locale={locale} />)</span>
                )}
              </div>
              {schedule.branch && (
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" /> {schedule.branch.name}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{t("noSchedule")}</p>
          )}
          {nextSchedule && (
            <div className="mt-2 rounded-md bg-muted/30 px-3 py-2">
              <p className="text-xs font-medium text-foreground">{t("nextShift")}: {nextSchedule.shiftPolicy?.name ?? "—"}</p>
              <p className="text-xs text-muted-foreground">{formatDayKey(nextSchedule.date, "en-US", { year: "numeric", month: "numeric", day: "numeric" })} · <TimeRange start={formatTime(nextSchedule.expectedStart)} end={formatTime(nextSchedule.expectedEnd)} /></p>
            </div>
          )}
          {lastPunch && (
            <p className="mt-2 text-xs text-muted-foreground">{t("lastActionAt", { action: displayPunchType(lastPunch.type, locale), time: formatTenantTime(lastPunch.timestamp, timeZone) })}</p>
          )}
          <Link href="/clock" className="mt-4 block">
            <Button size="lg" className="ba-btn-glow w-full rounded-xl shadow-[0_10px_30px_-10px_rgba(30,136,229,0.8)]">
              {nextAction === "CLOCK_IN" ? <><LogIn className="me-2 h-4 w-4" /> {t("clockIn")}</> : <><LogOut className="me-2 h-4 w-4" /> {t("clockOut")}</>}
            </Button>
          </Link>
        </CardContent>
      </Card>

      <StatGrid columns={2} className="sm:grid-cols-2">
        <StatCard label={t("presentMonth")} value={present} icon={CalendarCheck} tone="success" />
        <StatCard label={t("absentMonth")} value={absent} icon={CalendarX} tone="danger" />
        <StatCard label={t("lateMinutesStat")} value={totalLate} icon={Timer} tone="warning" />
        <StatCard label={t("workedHoursStat")} value={Math.floor(totalWorked / 60)} suffix="h" icon={Clock} />
      </StatGrid>
      <div className="-mt-2 flex justify-end">
        <a href={`/print/attendance/${employee.id}`} target="_blank" rel="noopener" className="text-xs font-medium text-primary hover:underline">{t("monthPdf")}</a>
      </div>

      {pendingRequests.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/40 p-3">
          <p className="text-sm font-medium text-amber-900">{t("pendingRequests", { count: pendingRequests.length })}</p>
          <Link href="/requests" className="mt-1 inline-block text-xs font-semibold text-amber-700 hover:underline">{t("viewRequests")}</Link>
        </Card>
      )}

      <div className="ba-stagger grid grid-cols-3 gap-3">
        <Link href="/my-schedule" className="ba-hover-lift group flex flex-col items-center rounded-2xl border border-border/80 bg-card p-3 text-center shadow-[var(--shadow-card)]">
          <span className="ba-tile h-9 w-9 rounded-xl" aria-hidden="true"><CalendarDays className="h-4 w-4" /></span>
          <p className="mt-2 text-xs font-medium text-foreground">{t("mySchedule")}</p>
        </Link>
        <Link href="/attendance" className="ba-hover-lift group flex flex-col items-center rounded-2xl border border-border/80 bg-card p-3 text-center shadow-[var(--shadow-card)]">
          <span className="ba-tile h-9 w-9 rounded-xl" aria-hidden="true"><ClipboardList className="h-4 w-4" /></span>
          <p className="mt-2 text-xs font-medium text-foreground">{t("myAttendance")}</p>
        </Link>
        <Link href="/requests" className="ba-hover-lift group flex flex-col items-center rounded-2xl border border-border/80 bg-card p-3 text-center shadow-[var(--shadow-card)]">
          <span className="ba-tile h-9 w-9 rounded-xl" aria-hidden="true"><CheckSquare className="h-4 w-4" /></span>
          <p className="mt-2 text-xs font-medium text-foreground">{t("myRequests")}</p>
        </Link>
      </div>
    </div>
  );
}
