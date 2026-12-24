/** /weekly — my team's last seven finished days: totals, branches, and who to talk to. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarCheck, CalendarRange, ChevronLeft, ChevronRight, MessageCircle, Timer, TimerReset, UserX } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { recordAbsencesSoon } from "@/lib/attendance/record-absences";
import { attendanceRate, weekSummary, type FollowUp } from "@/lib/attendance/weekly";
import { whatsappLink } from "@/lib/share/whatsapp";
import { addDaysYmd, dayKeyFromYmd, formatDayKey, isYmd, tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { PageHeader } from "@/components/app/PageHeader";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

const arrow = "rounded-md border border-border p-2 hover:bg-muted";

export default async function WeeklyPage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const companyId = session.tenantId;
  const scopes = await getPermissionAccessScopes({ companyId, userId: session.sub, legacyRole: session.role, permission: "attendance.team.view" });
  if (!hasTeamAccess(scopes)) return <NoAccess />;
  recordAbsencesSoon(companyId);

  const t = await getTranslations("weekly");
  const locale = await getLocale();
  const yesterday = addDaysYmd(tenantToday(await getCompanyTimeZone(companyId)).ymd, -1);
  const { to: asked } = await searchParams;
  const to = isYmd(asked) && asked < yesterday ? asked : yesterday;
  const week = await weekSummary(companyId, teamEmployeeScopeWhere(scopes), to);

  const dt = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const day = (ymd: string) => formatDayKey(dayKeyFromYmd(ymd), dt, { day: "numeric", month: "long" });
  const range = t("range", { from: day(week.from), to: day(week.to) });
  const rate = attendanceRate(week.now);
  const rateBefore = attendanceRate(week.before);
  const hadBefore = week.before.present + week.before.absent > 0;
  const hint = (value: string) => (hadBefore ? t("before", { value }) : undefined);
  const hours = (minutes: number) => t("hours", { value: Math.round(minutes / 6) / 10 });
  const person = (p: FollowUp) => (locale === "ar" && p.arabicName) || p.name;
  const reasons = (p: FollowUp) => [
    p.absent > 0 && t("absentDays", { count: p.absent }),
    p.lateDays > 0 && t("lateTimes", { count: p.lateDays, minutes: p.lateMinutes }),
    p.missingOut > 0 && t("missingOut", { count: p.missingOut }),
  ].filter(Boolean).join(locale === "ar" ? "، " : ", ");

  // Totals and branches only: a message gets forwarded, so no employee is named.
  const message = [
    `*${t("shareTitle")}* (${range})`,
    `${t("rate")}: ${rate ?? 0}%`,
    `${t("late")}: ${week.now.lateDays}`,
    `${t("absent")}: ${week.now.absent}`,
    ...(week.branches.length > 1 ? ["", ...week.branches.map((b) => t("shareBranch", { branch: b.name, rate: attendanceRate(b) ?? 0, late: b.lateDays, absent: b.absent }))] : []),
  ].join("\n");

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={t("title")} description={t("description")} icon={CalendarRange} />
      <nav className="flex flex-wrap items-center gap-3">
        <Link href={`?to=${addDaysYmd(to, -7)}`} aria-label={t("previous")} className={arrow}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Link>
        <p className="text-sm font-semibold text-foreground">{range}</p>
        {to < yesterday && <Link href={`?to=${addDaysYmd(to, 7)}`} aria-label={t("next")} className={arrow}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Link>}
        {rate !== null && (
          <a href={whatsappLink(null, message)} target="_blank" rel="noopener noreferrer" className="ms-auto inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground hover:bg-muted">
            <MessageCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />{t("share")}
          </a>
        )}
      </nav>

      {rate === null ? <Card className="border-border"><EmptyState title={t("empty")} icon={CalendarRange} /></Card> : (
        <>
          <StatGrid columns={4}>
            <StatCard label={t("rate")} value={rate} suffix="%" icon={CalendarCheck} tone="success" hint={hint(`${rateBefore ?? 0}%`)} />
            <StatCard label={t("late")} value={week.now.lateDays} icon={Timer} tone="warning" hint={hint(String(week.before.lateDays))} />
            <StatCard label={t("absent")} value={week.now.absent} icon={UserX} tone="danger" hint={hint(String(week.before.absent))} />
            <StatCard label={t("overtime")} value={hours(week.now.overtimeMinutes)} icon={TimerReset} hint={hint(hours(week.before.overtimeMinutes))} />
          </StatGrid>

          <Card className="gap-0 overflow-hidden border-border p-0">
            <div className="border-b border-border px-4 py-4">
              <h2 className="text-base font-bold text-foreground">{t("followTitle")}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{t("followRule")}</p>
            </div>
            {week.followUp.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">{t("followNone")}</p> : (
              <ul className="divide-y divide-border/60">
                {week.followUp.map((p) => (
                  <li key={p.employeeId}>
                    <Link href={`/employees/${p.employeeId}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 hover:bg-muted/50">
                      <span className="font-semibold text-foreground">{person(p)}{p.branch && <span className="ms-2 text-sm font-normal text-muted-foreground">{p.branch}</span>}</span>
                      <span className="text-sm text-foreground/80">{reasons(p)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {week.branches.length > 1 && (
            <Card className="gap-0 overflow-hidden border-border p-0">
              <h2 className="border-b border-border px-4 py-4 text-base font-bold text-foreground">{t("branchesTitle")}</h2>
              <div className="ba-table-wrap">
                <table className="ba-table">
                  <thead><tr><th>{t("branch")}</th><th>{t("rate")}</th><th>{t("late")}</th><th>{t("lateTime")}</th><th>{t("absent")}</th><th>{t("overtime")}</th></tr></thead>
                  <tbody>
                    {week.branches.map((b) => (
                      <tr key={b.id}>
                        <td className="font-semibold">{b.name}</td>
                        <td className="tabular-nums">{attendanceRate(b) ?? 0}%</td>
                        <td className="tabular-nums">{b.lateDays}</td>
                        <td className="tabular-nums">{hours(b.lateMinutes)}</td>
                        <td className="tabular-nums">{b.absent}</td>
                        <td className="tabular-nums">{hours(b.overtimeMinutes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
