/** /settings/work-rules — public holidays, rest-day attendance and overtime / holiday-work pay rules. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarHeart, Info } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { formatDayKey, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { payrollMonthOf, payrollPeriod } from "@/lib/hr/payroll-period";
import { deviceLockMode } from "@/lib/attendance/device-lock";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { AddHolidayForm, EditHolidayForm, EgyptPresetButton } from "./HolidayForms";
import { DepartmentRestDayToggle } from "./DepartmentRestDayToggle";
import { AbsenceRulesForm, CloseDayForm, DeviceLockForm, PayRulesForm } from "./PayRulesForm";
import { companyPayRulesFrom } from "@/lib/hr/work-pay-rules";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarHeart as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";
/** Its actions may work through a thousand employees. */
export const maxDuration = 300;

export default async function WorkRulesPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const t = await getTranslations("workRules");
  const locale = await getLocale();
  const access = await evaluatePermission({
    companyId: session.tenantId,
    userId: session.sub,
    legacyRole: session.role,
    permission: "company.settings.manage",
  });
  if (!access.allowed) return <div className="p-4 text-sm text-muted-foreground">{t("forbidden")}</div>;

  const tid = session.tenantId;
  const timeZone = await getCompanyTimeZone(tid);
  const currentYear = Number(tenantYmd(new Date(), timeZone).slice(0, 4));
  const params = await searchParams;
  const requested = Number(params.year);
  const year = Number.isInteger(requested) && requested >= 2000 && requested <= 2100 ? requested : currentYear;
  const years = [...new Set([currentYear - 1, currentYear, currentYear + 1, 2027])].sort();

  const [holidays, departments, settings] = await Promise.all([
    db.publicHoliday.findMany({
      where: { companyId: tid, date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
      orderBy: { date: "asc" },
    }),
    db.department.findMany({ where: { companyId: tid, active: true }, select: { id: true, name: true, allowClockOnDaysOff: true }, orderBy: { name: "asc" } }),
    db.companySettings.findUnique({ where: { companyId: tid } }),
  ]);
  const payRules = companyPayRulesFrom(settings);
  const current = await payrollMonthOf(tid);
  const period = await payrollPeriod(tid, current.year, current.month);
  const dateLocale = locale === "ar" ? "ar-EG" : "en-US";
  const estimatedCount = holidays.filter((h) => h.estimated).length;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
        back={{ href: "/settings", label: t("backToSettings") }}
      />

      <Card id="holidays">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-semibold text-foreground">{t("holidaysTitle")}</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">{t("holidaysDesc")}</p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("holidayYear")}>
              {years.map((y) => (
                <Link
                  key={y}
                  href={`/settings/work-rules?year=${y}#holidays`}
                  role="tab"
                  aria-selected={y === year}
                  className="ba-pill" data-active={y === year}
                >
                  <bdi dir="ltr">{y}</bdi>
                </Link>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-start gap-3 rounded-xl border border-sky-300/50 bg-sky-50/50 p-3 text-xs text-foreground dark:border-sky-500/30 dark:bg-sky-500/10">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" />
            <div className="flex-1 space-y-2">
              <p>{t("presetExplain")}</p>
              <EgyptPresetButton />
            </div>
          </div>

          {estimatedCount > 0 && (
            <p className="rounded-lg border border-amber-300/60 bg-amber-50/60 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              {t("estimatedWarning", { count: estimatedCount })}
            </p>
          )}

          {holidays.length === 0 ? (
            <EmptyState title={t("noHolidays", { year })} icon={CalendarHeart} />
          ) : (
            <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
              {holidays.map((h) => (
                <li key={h.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{locale === "ar" ? (h.nameAr || h.name) : h.name}</p>
                    <p className="text-xs text-muted-foreground">
                      <bdi dir="ltr">{formatDayKey(h.date, dateLocale, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</bdi>
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {h.estimated && <Badge variant="outline" className="border-amber-400 text-[11px] text-amber-800 dark:text-amber-200">{t("estimatedBadge")}</Badge>}
                      {h.officialId && <Badge variant="outline" className="text-[11px]">{t(h.customized ? "officialCustomized" : "officialFollows")}</Badge>}
                      {!h.paid && <Badge variant="outline" className="text-[11px]">{t("unpaidBadge")}</Badge>}
                    </div>
                  </div>
                  <EditHolidayForm holiday={{ id: h.id, date: ymdFromDayKey(h.date), name: h.name, nameAr: h.nameAr, paid: h.paid, estimated: h.estimated, customized: h.customized && h.officialId !== null }} />
                </li>
              ))}
            </ul>
          )}

          <div className="rounded-xl border border-dashed border-border p-3">
            <h3 className="mb-2 text-xs font-semibold text-foreground">{t("addHolidayTitle")}</h3>
            <AddHolidayForm />
          </div>
        </CardContent>
      </Card>

      <Card id="rest-days">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("restDayTitle")}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{t("restDayDesc")}</p>
        </CardHeader>
        <CardContent>
          {departments.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("restDayNoDepartments")}</p>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/70">
              {departments.map((d) => <DepartmentRestDayToggle key={d.id} departmentId={d.id} name={d.name} allowed={d.allowClockOnDaysOff} />)}
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">{t("restDayNoDepartmentNote")}</p>
        </CardContent>
      </Card>

      <Card id="absences">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("absenceTitle")}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{t("absenceDesc")}</p>
        </CardHeader>
        <CardContent><AbsenceRulesForm on={Boolean(settings?.autoAbsenceFrom)} restDaysPerWeek={settings?.restDaysPerWeek ?? 1} /></CardContent>
      </Card>

      <Card id="closing-day">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("closeDayTitle")}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{t("closeDayDesc")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <CloseDayForm day={settings?.payrollCloseDay ?? 0} />
          <p className="text-sm font-semibold text-foreground">{t("closeDayNow", { from: formatDayKey(period.start, locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long" }), to: formatDayKey(period.end, locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) })}</p>
        </CardContent>
      </Card>

      <Card id="devices">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("deviceLockTitle")}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{t("deviceLockDesc")}</p>
        </CardHeader>
        <CardContent><DeviceLockForm mode={deviceLockMode(settings?.deviceLockMode)} /></CardContent>
      </Card>

      <Card id="pay-rules">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("payRulesTitle")}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{t("payRulesDesc")}</p>
        </CardHeader>
        <CardContent>
          <PayRulesForm values={{
            ...payRules,
            requireApprovalOvertime: settings?.requireApprovalOvertime ?? true,
            overtimeRequestMode: settings?.overtimeRequestMode ?? "OFF",
            overtimeApproverLevel: settings?.overtimeApproverLevel ?? "BRANCH",
            overtimeApprovalSteps: settings?.overtimeApprovalSteps === 2 ? 2 : 1,
            overtimeRequestsFrom: settings?.overtimeRequestsFrom?.toISOString() ?? null,
            timeZone: settings?.timezone || "Africa/Cairo",
          }} />
        </CardContent>
      </Card>
    </div>
  );
}
