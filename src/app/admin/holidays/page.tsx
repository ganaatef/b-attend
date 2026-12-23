/** /admin/holidays: official holidays for every company; moving one here moves it everywhere. */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarHeart } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { canViewPlatformPage } from "@/lib/auth/platform-pages";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { formatDayKey, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { PageHeader } from "@/components/app/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { AddOfficialHoliday, EditOfficialHoliday, EgyptYearButton } from "./OfficialHolidayForms";

export const generateMetadata = () => adminPageMetadata("officialHolidays");
export const dynamic = "force-dynamic";
/** One change may recalculate a day in every company. */
export const maxDuration = 300;

export default async function OfficialHolidaysPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "platform" || !canViewPlatformPage("holidays", session.role)) redirect("/admin");
  const t = await getTranslations("officialHolidays");
  const arabic = (await getLocale()) === "ar";
  const today = tenantYmd(new Date(), "Africa/Cairo");
  const thisYear = Number(today.slice(0, 4));
  const asked = Number((await searchParams).year);
  // From December on, next year's calendar is the one being prepared.
  const year = [thisYear, thisYear + 1, thisYear + 2].includes(asked) ? asked : today.slice(5) >= "12-01" ? thisYear + 1 : thisYear;
  const [holidays, companies] = await Promise.all([
    db.officialHoliday.findMany({ where: { date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } }, orderBy: { date: "asc" }, include: { copies: { select: { customized: true } } } }),
    db.tenant.count({ where: { deletedAt: null } }),
  ]);
  const label = (date: Date) => formatDayKey(date, arabic ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle", { count: companies })} icon={CalendarHeart} />
      <nav aria-label={t("year")} className="flex gap-1.5">
        {[thisYear, thisYear + 1, thisYear + 2].map((y) => <Link key={y} href={`/admin/holidays?year=${y}`} aria-current={y === year ? "page" : undefined} className="ba-pill" data-active={y === year}>{y}</Link>)}
      </nav>
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">{t("listTitle", { year: String(year) })}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <EgyptYearButton year={year} />
          {holidays.length === 0 ? <EmptyState title={t("empty")} icon={CalendarHeart} /> : (
            <ul className="divide-y divide-border/60">
              {holidays.map((h) => {
                const own = h.copies.filter((c) => c.customized).length;
                const moved = h.occasionDate.getTime() !== h.date.getTime();
                return (
                  <li key={h.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold text-foreground">{arabic ? h.nameAr : h.name}</span>
                      {h.estimated && <Badge variant="outline" className="border-amber-400 text-amber-800 dark:text-amber-200">{t("estimated")}</Badge>}
                      {moved && <Badge variant="outline">{t("moved")}</Badge>}
                    </div>
                    <p className="text-sm text-foreground">{label(h.date)}{moved && <span className="text-muted-foreground"> ({t("occasion", { date: label(h.occasionDate) })})</span>}</p>
                    <p className="text-xs text-muted-foreground">{t("copies", { count: h.copies.length - own })}{own > 0 && <> {t("ownDates", { count: own })}</>}</p>
                    <EditOfficialHoliday holiday={{ id: h.id, date: ymdFromDayKey(h.date), name: h.name, nameAr: h.nameAr, estimated: h.estimated }} past={ymdFromDayKey(h.date) <= today} />
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">{t("addTitle")}</CardTitle></CardHeader>
        <CardContent><AddOfficialHoliday year={year} /></CardContent>
      </Card>
    </div>
  );
}
