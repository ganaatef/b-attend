/** /attendance/absences — absent days of my team this payroll month, and what each one was. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, UserX } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { closingDetail, closingList, parseMonth } from "@/lib/mobile/closing";
import { hasTeam, managerScopes } from "@/lib/mobile/manager";
import { payrollMonthOf, payrollPeriod } from "@/lib/hr/payroll-period";
import { dayKeyFromYmd, formatDayKey, formatTenantTime } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { cn } from "@/lib/utils";
import { AbsenceDays } from "./AbsenceDays";

export const dynamic = "force-dynamic";

const ym = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

export default async function AbsencesPage({ searchParams }: { searchParams: Promise<{ month?: string; employee?: string; date?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const companyId = session.tenantId;
  const self = await db.employee.findFirst({ where: { companyId, userId: session.sub, deletedAt: null }, select: { id: true } });
  const actor = { companyId, userId: session.sub, role: session.role, email: session.email, employeeId: self?.id ?? "" };
  const scopes = await managerScopes(actor);
  if (!hasTeam(scopes.overtime)) return <NoAccess />;

  const params = await searchParams;
  const t = await getTranslations("absences");
  const locale = await getLocale();
  const { year, month } = await parseMonth(params.month ?? null, companyId);
  const [rows, current, period] = await Promise.all([closingList(actor, scopes, year, month), payrollMonthOf(companyId), payrollPeriod(companyId, year, month)]);
  const timeZone = await getCompanyTimeZone(companyId);
  const absent = rows.filter((r) => r.absent + r.missingOut > 0).sort((a, b) => b.absent + b.missingOut - a.absent - a.missingOut);
  const detail = params.employee ? await closingDetail(actor, scopes, params.employee, year, month) : null;
  const dt = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const day = (d: Date) => formatDayKey(d, dt, { day: "numeric", month: "long" });
  const name = (e: { name: string; arabicName: string | null }) => (locale === "ar" && e.arabicName) || e.name;
  const shift = (by: number) => { const d = new Date(Date.UTC(year, month - 1 + by, 1)); return ym(d.getUTCFullYear(), d.getUTCMonth() + 1); };
  const isCurrent = ym(year, month) >= ym(current.year, current.month);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader title={t("title")} description={t("description")} icon={UserX} />
      <nav className="flex flex-wrap items-center gap-3">
        <Link href={`/attendance/team-month?month=${ym(year, month)}`} className="text-sm font-semibold underline">{t("teamMonthLink")}</Link>
        <Link href={`?month=${shift(-1)}`} aria-label={t("previous")} className="rounded-md border border-border p-2"><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Link>
        <p className="text-sm font-semibold text-foreground">{formatDayKey(dayKeyFromYmd(`${ym(year, month)}-01`), dt, { month: "long", year: "numeric" })} <span className="font-normal text-muted-foreground">({day(period.start)} – {day(period.end)})</span></p>
        {!isCurrent && <Link href={`?month=${shift(1)}`} aria-label={t("next")} className="rounded-md border border-border p-2"><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Link>}
      </nav>
      <div className={cn("grid items-start gap-4", detail && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]")}>
        <Card className={cn("overflow-hidden border-border p-0", detail && "order-2 lg:order-1")}>
          {absent.length === 0 ? <EmptyState title={t("empty")} icon={UserX} /> : (
            <ul className="max-h-[70vh] divide-y divide-border/60 overflow-y-auto">
              {absent.map((r) => (
                <li key={r.id}>
                  <Link href={`?month=${ym(year, month)}&employee=${r.id}`} aria-current={detail?.employee.id === r.id ? "true" : undefined} className={cn("flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50", detail?.employee.id === r.id && "bg-muted")}>
                    <span className="min-w-0"><span className="block font-semibold text-foreground">{name(r)}</span><span className="block truncate text-xs text-muted-foreground">{[r.code, r.jobTitle, r.branch].filter(Boolean).join("، ")}</span></span>
                    <span className="shrink-0 text-end text-sm font-semibold tabular-nums text-destructive">{r.absent > 0 && <span className="block">{t("days", { count: r.absent })}</span>}{r.missingOut > 0 && <span className="block text-amber-800 dark:text-amber-200">{t("openDays", { count: r.missingOut })}</span>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {detail && (
          <Card className="order-1 border-border p-5 lg:order-2">
            <h2 className="font-semibold text-foreground">{name(detail.employee)}</h2>
            <AbsenceDays
              key={`${detail.employee.id}-${year}-${month}`}
              employeeId={detail.employee.id}
              days={detail.absences.map((a) => ({ ...a, label: formatDayKey(dayKeyFromYmd(a.date), dt, { weekday: "long", day: "numeric", month: "long" }) }))}
              restDays={detail.restDays.map((d) => ({ date: d, label: formatDayKey(dayKeyFromYmd(d), dt, { weekday: "long", day: "numeric", month: "long" }) }))}
              openDays={detail.missingOut.map((d) => ({ date: d.date, label: formatDayKey(dayKeyFromYmd(d.date), dt, { weekday: "long", day: "numeric", month: "long" }), clockIn: d.clockIn ? formatTenantTime(new Date(d.clockIn), timeZone, dt) : null, waiting: d.pendingFix }))}
              rest={detail.rest}
              initialDate={params.date}
              canConvertToLeave={detail.canConvertToLeave}
              leaveTypes={detail.leaveTypes.map(type=>({id:type.id,name:locale==="ar"&&type.nameAr||type.name}))}
            />
          </Card>
        )}
      </div>
    </div>
  );
}
