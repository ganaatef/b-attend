import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { payrollMonthOf } from "@/lib/hr/payroll-period";
import { loadTeamMonth, MONTH_FILTERS, type CellStatus } from "@/lib/attendance/team-month";
import { dayKeyFromYmd, formatDayKey, formatTenantTime } from "@/lib/time/tenant-time";
import { PageHeader } from "@/components/app/PageHeader";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
const colors: Record<CellStatus, string> = {
  WORKED: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  ABSENT: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  MISSING: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  PENDING: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200",
  REST: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  LEAVE: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  HOLIDAY: "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200",
  ONGOING: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
  SCHEDULED: "bg-muted text-foreground",
  NO_RECORD: "bg-muted/30 text-muted-foreground",
  NOT_EMPLOYED: "text-muted-foreground/70",
};
const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2,"0")}`;
const pick = (x: unknown) => typeof x === "string" ? x : "";

export default async function TeamMonthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const companyId = session.tenantId;
  const [t, locale, params, current] = await Promise.all([getTranslations("teamMonth"), getLocale(), searchParams, payrollMonthOf(companyId)]);
  const requestedMonth = pick(params.month);
  const parsed = /^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.exec(requestedMonth);
  const year = parsed ? Number(parsed[1]) : current.year;
  const month = parsed ? Number(parsed[2]) : current.month;
  const key = monthKey(year, month);
  const branch = pick(params.branch).slice(0, 100), department = pick(params.department).slice(0, 100);
  const data = await loadTeamMonth({ companyId, userId: session.sub, role: session.role }, { year, month, branch, department, q: pick(params.q), filter: pick(params.filter), page: Number(pick(params.page)) || 1 });
  if (!data) return <NoAccess />;
  if (data.invalidPeriod) return <div className="max-w-6xl space-y-4"><PageHeader title={t("title")} icon={CalendarRange} /><p role="alert">{t("invalidPeriod")}</p></div>;
  const dt = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const format = (date: string, options: Intl.DateTimeFormatOptions) => formatDayKey(dayKeyFromYmd(date), dt, options);
  const dayName = (date: string) => format(date, { weekday: "short" });
  const rangeText = t("range", { from: format(data.start,{ day:"numeric",month:"short",year:"numeric" }), to: format(data.end,{day:"numeric",month:"short",year:"numeric"}) });
  const query = (changes: Record<string,string>) => {
    const p = new URLSearchParams({month:key,branch,department,q:data.q,filter:data.filter,page:String(data.page),...changes});
    for (const [k,v] of [...p]) if (!v) p.delete(k);
    return `?${p.toString()}`;
  };
  const shift = (amount: number) => {const d=new Date(Date.UTC(year,month-1+amount,1));return monthKey(d.getUTCFullYear(),d.getUTCMonth()+1);};
  const label = (state: CellStatus) => t(`state_${state}`);
  return <div className="mx-auto min-w-0 max-w-full space-y-4">
    <PageHeader title={t("title")} description={t("description")} icon={CalendarRange} />
    <Card className="min-w-0 space-y-3 p-4">
      <nav className="flex flex-wrap items-center gap-2">
        <Link href={query({month:shift(-1),page:"1"})} aria-label={t("previous")} className="rounded-md border p-2"><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Link>
        <span className="font-semibold">{format(`${key}-01`,{month:"long",year:"numeric"})}</span>
        <Link href={query({month:shift(1),page:"1"})} aria-label={t("next")} className="rounded-md border p-2"><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Link>
        <span className="text-sm text-muted-foreground">{rangeText}</span>
      </nav>
      {data.closed && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t("closed")}</p>}
      <form method="get" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] items-end">
        <input type="hidden" name="month" value={key}/>
        <label className="min-w-0 space-y-1 text-sm"><span className="block font-medium">{t("search")}</span><input name="q" defaultValue={data.q} maxLength={100} className="h-10 w-full rounded-md border border-input bg-background px-3" placeholder={t("searchHint")}/></label>
        <label className="min-w-0 space-y-1 text-sm"><span className="block font-medium">{t("branch")}</span><select name="branch" defaultValue={branch} className="h-10 w-full rounded-md border border-input bg-background px-2"><option value="">{t("allBranches")}</option>{data.branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label className="min-w-0 space-y-1 text-sm"><span className="block font-medium">{t("department")}</span><select name="department" defaultValue={department} className="h-10 w-full rounded-md border border-input bg-background px-2"><option value="">{t("allDepartments")}</option>{data.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="min-w-0 space-y-1 text-sm"><span className="block font-medium">{t("filter")}</span><select name="filter" defaultValue={data.filter} className="h-10 w-full rounded-md border border-input bg-background px-2">{MONTH_FILTERS.map(f=><option key={f} value={f}>{t(`filter_${f}`)}</option>)}</select></label>
        <div className="flex items-center gap-2"><Button type="submit">{t("apply")}</Button><Link className="text-sm underline" href={`?month=${key}`}>{t("clear")}</Link></div>
      </form>
      <div className="flex flex-wrap gap-1.5" aria-label={t("legend")}>{(Object.keys(colors) as CellStatus[]).map(s=><span key={s} className={`rounded-md px-2 py-1 text-xs font-medium ${colors[s]}`}>{label(s)}</span>)}</div>
      <p className="text-sm text-muted-foreground">{t("scrollHint")} {t("unknownHint")}</p>
    </Card>
    <Card className="min-w-0 gap-0 overflow-hidden border-border p-0">
      <div className="flex items-center justify-between gap-2 border-b p-3 text-sm"><span>{t("employeeCount",{count:data.total})}</span><span>{t("page",{page:data.page,pages:data.pages})}</span></div>
      {data.rows.length===0 ? <p className="p-8 text-center text-muted-foreground">{t("empty")}</p> :
      <div tabIndex={0} aria-label={t("title")} className="relative max-h-[70vh] min-w-0 overflow-auto focus-visible:outline-2 focus-visible:outline-primary">
        <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
          <thead><tr className="sticky top-0 z-20">
            <th scope="col" className="sticky start-0 z-30 min-w-36 max-w-48 border-b border-e bg-card p-2 text-start">{t("employee")}</th>
            {data.dates.map(d=><th scope="col" key={d} className="min-w-[80px] border-b border-e bg-card p-2 text-center"><div>{format(d,{day:"numeric",month:"numeric"})}</div><div className="font-normal text-muted-foreground">{dayName(d)}</div></th>)}
            <th scope="col" className="min-w-24 border-b border-e bg-card p-2">{t("totals")}</th>
          </tr></thead>
          <tbody>{data.rows.map(r=>{
            const name=(locale==="ar"&&r.arabicName)||r.name;
            const counts=r.cells.reduce((a,c)=>(a[c.state]=(a[c.state]??0)+1,a),{} as Partial<Record<CellStatus,number>>);
            return <tr key={r.id}>
              <th scope="row" className="sticky start-0 z-10 min-w-36 max-w-48 border-b border-e bg-card p-2 text-start">
                <p className="font-semibold break-words">{name}</p><p className="font-normal text-muted-foreground break-words">{r.code} · {[r.branch,r.department].filter(Boolean).join(" · ")}</p>
              </th>
              {r.cells.map(c=>{
                const kind=c.state==="ABSENT"&&c.absenceKind ? (c.absenceKind==="EXCUSED" ? t("excused") : t("unexcused")) : label(c.state);
                const times=[c.clockIn?formatTenantTime(c.clockIn,data.timeZone,dt):null,c.clockOut?formatTenantTime(c.clockOut,data.timeZone,dt):null].filter(Boolean);
                const tip=`${name} · ${c.date} · ${kind}${times.length?" · "+times.join(" – "):""}`;
                const content=<><span className="font-semibold">{kind}</span>{times.length>0&&<span className="block tabular-nums" dir="ltr">{times.join(" – ")}</span>}{c.lateMinutes>0&&<span className="block">{t("late",{minutes:c.lateMinutes})}</span>}{c.overtimeMinutes>0&&<span className="block">{t("ot",{minutes:c.overtimeMinutes})}</span>}</>;
                return <td key={c.date} className="border-b border-e p-0.5 align-top text-center">{c.actionable?<Link aria-label={`${tip} · ${t("correct")}`} title={tip} href={`/attendance/absences?month=${key}&employee=${encodeURIComponent(r.id)}&date=${c.date}#day-${c.date}`} className={`block min-h-12 rounded p-1 underline-offset-2 hover:underline ${colors[c.state]}`}>{content}</Link>:<div title={tip} className={`min-h-12 rounded p-1 ${colors[c.state]}`}>{content}</div>}</td>;
              })}
              <td className="border-b border-e p-2 align-top text-xs"><div>{t("workedTotal",{count:counts.WORKED??0})}</div><div>{t("absentTotal",{count:counts.ABSENT??0})}</div><div>{t("restTotal",{count:counts.REST??0})}</div><div>{t("leaveTotal",{count:counts.LEAVE??0})}</div></td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
      <nav className="flex items-center justify-between border-t p-3 text-sm">
        {data.page>1?<Link className="rounded-md border px-3 py-2" href={query({page:String(data.page-1)})}>{t("prevPage")}</Link>:<span/>}
        {data.page<data.pages?<Link className="rounded-md border px-3 py-2" href={query({page:String(data.page+1)})}>{t("nextPage")}</Link>:<span/>}
      </nav>
    </Card>
  </div>;
}
