/** /overtime — the team's recorded overtime, paid or only followed internally. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Timer } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { overtimeLog } from "@/lib/attendance/overtime-log";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { dayKeyFromYmd, formatDayKey } from "@/lib/time/tenant-time";

export const dynamic = "force-dynamic";

export default async function OvertimePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const log = await overtimeLog({ companyId: session.tenantId, userId: session.sub, role: session.role }, (await searchParams).month);
  if (!log) return <NoAccess />;
  const [t, locale] = await Promise.all([getTranslations("overtimeLog"), getLocale()]);
  const lc = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const hm = (m: number) => t("hm", { h: Math.floor(m / 60), m: m % 60 });
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("title")} description={log.paid ? t("paid") : t("unpaid")} icon={Timer} />
      <p className="text-sm font-semibold text-foreground">{formatDayKey(dayKeyFromYmd(log.period.from), lc, { day: "numeric", month: "long" })} – {formatDayKey(dayKeyFromYmd(log.period.to), lc, { day: "numeric", month: "long", year: "numeric" })}</p>
      <form className="flex flex-wrap items-end gap-2"><input type="month" name="month" defaultValue={log.month} aria-label={t("month")} className="h-10 max-w-full rounded-md border border-input bg-card px-3 text-sm" dir="ltr" /><button type="submit" className="ba-action">{t("show")}</button></form>
      <Card>
        <CardContent className="p-0">
          <p className="border-b border-border px-5 py-4 text-sm">{t("total", { time: hm(log.totalMinutes), people: log.people.length })}</p>
          {log.people.length === 0 ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">{t("none")}</p> : log.people.map((p) => (
            <details key={p.id} className="border-b border-border last:border-0">
              <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="min-w-0 flex-1"><span className="block font-bold text-foreground">{locale === "ar" ? p.name : p.nameEn} <span className="text-xs font-medium text-muted-foreground">#{p.code}</span></span><span className="text-xs text-muted-foreground">{p.branch}</span></span>
                <span className="font-bold tabular-nums">{hm(p.minutes)}</span>
              </summary>
              <ul className="space-y-1 bg-muted/30 px-5 py-3 text-sm">
                {p.approvedMinutes > 0 && <li className="font-semibold text-emerald-700">{t("approved", { time: hm(p.approvedMinutes) })}</li>}
                {p.days.map((d) => <li key={d.date} className="flex justify-between"><span>{formatDayKey(dayKeyFromYmd(d.date), lc, { weekday: "long", day: "numeric", month: "long" })}</span><span className="tabular-nums">{hm(d.minutes)}</span></li>)}
                <li><Link href={`/employees/${p.id}`} className="font-semibold text-[#1565c0] hover:underline">{t("openFile")}</Link></li>
              </ul>
            </details>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
