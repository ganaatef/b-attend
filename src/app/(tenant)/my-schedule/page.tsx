/** /my-schedule — employee self-service schedule view */
import { db } from "@/lib/db";
import { addDaysYmd, dayKeyFromYmd, formatDayKey, formatTenantTime, monthRangeYmd, tenantToday, weekdayOfYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { CalendarClock, Clock, MapPin } from "lucide-react";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { employeeDisplayName } from "@/lib/employee-display";
import { getStatusLabel } from "@/lib/status-labels";
import { TimeRange, Duration } from "@/components/LtrValue";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarDays as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function MySchedulePage() {
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;
  const t = await getTranslations("mySchedule");
  const tSchedules = await getTranslations("schedules");
  const locale = await getLocale();

  const user = await db.user.findUnique({ where: { id: session.sub }, include: { employee: { include: { branch: true } } } });
  const employee = user?.employee;

  if (!employee) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <EmptyState title={t("noEmployeeTitle")} description={t("noEmployeeDesc")} icon={CalendarClock} />
      </div>
    );
  }

  // Dates are the tenant's calendar dates (schedule keys are UTC midnight of them).
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const { ymd: todayYmd, key: today } = tenantToday(timeZone);
  const weekEnd = dayKeyFromYmd(addDaysYmd(todayYmd, 7));
  const month = monthRangeYmd(todayYmd);
  const daysInMonth = Number(addDaysYmd(month.endExclusive, -1).slice(8, 10));
  const todayOfMonth = Number(todayYmd.slice(8, 10));

  const [todaySchedule, upcomingSchedules, monthlySchedules, lastPunch] = await Promise.all([
    db.schedule.findUnique({
      where: { companyId_employeeId_date: { companyId: session.tenantId, employeeId: employee.id, date: today } },
      include: { shiftPolicy: true, branch: true },
    }),
    db.schedule.findMany({
      where: { companyId: session.tenantId, employeeId: employee.id, date: { gt: today, lt: weekEnd } },
      include: { shiftPolicy: true, branch: true },
      orderBy: { date: "asc" },
    }),
    db.schedule.findMany({
      where: { companyId: session.tenantId, employeeId: employee.id, date: { gte: dayKeyFromYmd(month.start), lt: dayKeyFromYmd(month.endExclusive) } },
      include: { shiftPolicy: true },
      orderBy: { date: "asc" },
    }),
    db.punch.findFirst({
      where: { companyId: session.tenantId, employeeId: employee.id },
      orderBy: { timestamp: "desc" },
    }),
  ]);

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

  const dayNames = locale === "ar"
    ? ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("title")}
        description={<>{employeeDisplayName(employee, locale)} · {employee.branch?.name ?? t("noBranch")}</>}
        icon={PageIcon}
      />

      <Card className="border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">{t("todaysShift")}</CardTitle>
        </CardHeader>
        <CardContent>
          {todaySchedule ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">{todaySchedule.shiftPolicy?.name ?? "—"}</span>
                <Badge variant="outline" className="text-xs">{getStatusLabel(todaySchedule.status, locale)}</Badge>
              </div>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> <TimeRange start={formatTime(todaySchedule.expectedStart)} end={formatTime(todaySchedule.expectedEnd)} /></span>
                {calcMins(todaySchedule.expectedStart, todaySchedule.expectedEnd) > 0 && (
                  <span className="text-xs">(<Duration minutes={calcMins(todaySchedule.expectedStart, todaySchedule.expectedEnd)} locale={locale} />)</span>
                )}
              </div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" /> {todaySchedule.branch?.name ?? "—"}
              </div>
              {lastPunch && (
                <div className="mt-2 text-sm text-muted-foreground">
                  Last action: {lastPunch.type === "CLOCK_IN" ? "Clocked in" : "Clocked out"} at{" "}
                  {formatTenantTime(lastPunch.timestamp, timeZone, locale === "ar" ? "ar-EG" : "en-US")}
                </div>
              )}
              <div className="mt-2">
                <Link href="/clock" className="text-xs font-medium text-brand-accent hover:underline">Go to Clock →</Link>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noScheduleToday")}</p>
          )}
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">{t("upcomingShifts")}</CardTitle>
        </CardHeader>
        <CardContent>
          {upcomingSchedules.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noUpcoming")}</p>
          ) : (
            <div className="space-y-2">
              {upcomingSchedules.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                  <div>
                    <p className="text-sm font-medium text-foreground">{dayNames[weekdayOfYmd(ymdFromDayKey(s.date))]} {formatDayKey(s.date, "en-US", { year: "numeric", month: "numeric", day: "numeric" })}</p>
                    <p className="text-xs text-muted-foreground">{s.shiftPolicy?.name ?? "—"}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-xs text-muted-foreground"><TimeRange start={formatTime(s.expectedStart)} end={formatTime(s.expectedEnd)} /></p>
                    {calcMins(s.expectedStart, s.expectedEnd) > 0 && (
                      <p className="text-xs text-muted-foreground">(<Duration minutes={calcMins(s.expectedStart, s.expectedEnd)} locale={locale} />)</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">{t("monthlyOverview")}</CardTitle>
        </CardHeader>
        <CardContent>
          {monthlySchedules.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noMonthlyData")}</p>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {dayNames.map((d) => (
                <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">{d}</div>
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const hasSchedule = monthlySchedules.some((s) => Number(ymdFromDayKey(s.date).slice(8, 10)) === i + 1);
                const isToday = i + 1 === todayOfMonth;
                return (
                  <div key={i} className={`text-center text-xs py-1.5 rounded ${isToday ? "bg-brand-accent text-white font-bold" : hasSchedule ? "bg-brand-accent/10 text-brand-accent" : "text-muted-foreground"}`}>
                    {i + 1}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
