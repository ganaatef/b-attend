/** /attendance — employee's own attendance history */
import { db } from "@/lib/db";
import { dayKeyFromYmd, formatDayKey, formatTenantDate, formatTenantTime, monthRangeYmd, tenantYmd } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { getSession } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { ClipboardList } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { getLocaleCode } from "@/lib/locale";
import { Duration, TimeRange } from "@/components/LtrValue";
import { PageHeader } from "@/components/app/PageHeader";
import { ClipboardList as PageIcon } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const session = await getSession();
  if (!session?.tenantId) return null;
  const t = await getTranslations("attendance");
  const locale = await getLocaleCode();
  const user = await db.user.findUnique({ where: { id: session.sub }, include: { employee: true } });
  const employee = user?.employee;
  if (!employee) return <EmptyState title={t("noEmployeeTitle")} icon={ClipboardList} />;

  const now = new Date();
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const monthStart = dayKeyFromYmd(monthRangeYmd(tenantYmd(now, timeZone)).start);
  const days = await db.attendanceDay.findMany({
    where: { employeeId: employee.id, date: { gte: monthStart } },
    orderBy: { date: "desc" },
  });

  const stats = {
    present: days.filter((d) => ["ON_TIME", "LATE", "OVERTIME", "EARLY_LEAVE", "LATE_AND_EARLY_LEAVE"].includes(d.status)).length,
    absent: days.filter((d) => d.status === "ABSENT").length,
    late: days.filter((d) => d.status === "LATE" || d.status === "LATE_AND_EARLY_LEAVE").length,
    overtime: days.filter((d) => d.overtimeMinutes > 0).length,
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={t("myAttendance")}
        description={<>{employee.fullName} · <bdi dir="ltr">{formatTenantDate(now, timeZone, locale === "ar" ? "ar-EG" : "en-US", { month: "long", year: "numeric" })}</bdi></>}
        icon={PageIcon}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border-border p-3"><p className="text-2xl font-bold text-foreground">{stats.present}</p><p className="text-xs text-muted-foreground">{t("present")}</p></Card>
        <Card className="border-border p-3"><p className="text-2xl font-bold text-foreground">{stats.absent}</p><p className="text-xs text-muted-foreground">{t("absent")}</p></Card>
        <Card className="border-border p-3"><p className="text-2xl font-bold text-foreground">{stats.late}</p><p className="text-xs text-muted-foreground">{t("lateDays")}</p></Card>
        <Card className="border-border p-3"><p className="text-2xl font-bold text-foreground">{stats.overtime}</p><p className="text-xs text-muted-foreground">{t("overtimeDays")}</p></Card>
      </div>
      <Card className="border-border">
        {days.length === 0 ? <EmptyState title={t("noAttendanceYet")} icon={ClipboardList} /> : (
          <div className="divide-y divide-border/60">
            {days.map((d) => (
              <div key={d.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-foreground"><bdi dir="ltr">{formatDayKey(d.date, locale === "ar" ? "ar-EG" : "en-US", { weekday: "short", month: "short", day: "numeric" })}</bdi></p>
                  <p className="text-xs text-muted-foreground">
                    <TimeRange start={d.actualClockIn ? formatTenantTime(d.actualClockIn, timeZone) : "—"} end={d.actualClockOut ? formatTenantTime(d.actualClockOut, timeZone) : "—"} />
                    {" · "}<Duration minutes={d.workedMinutes} locale={locale} />
                  </p>
                </div>
                <Badge variant="outline" className="text-xs">{getStatusLabel(d.status, locale)}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
