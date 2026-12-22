/** /tasks/reports — who got what done, on time or not, by employee / directorate / branch / department. */
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, BarChart3, Download } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { taskReport, REPORT_GROUPS, type ReportRow } from "@/lib/tasks/report";
import { PageHeader } from "@/components/app/PageHeader";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

type Search = { from?: string; to?: string; group?: string; division?: string; branch?: string; department?: string };
const pct = (value: number | null) => (value === null ? "—" : `${Math.round(value * 100)}%`);

export default async function TaskReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const sp = await searchParams;
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email };
  const report = await taskReport(actor, { from: sp.from, to: sp.to, groupBy: sp.group, divisionId: sp.division || undefined, branchId: sp.branch || undefined, departmentId: sp.department || undefined });
  if (!report) return <NoAccess />;
  const t = await getTranslations("taskReports");
  const [divisions, branches, departments] = await Promise.all([
    db.division.findMany({ where: { companyId: session.tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.branch.findMany({ where: { companyId: session.tenantId, deletedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.department.findMany({ where: { companyId: session.tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const query = new URLSearchParams({ from: report.from, to: report.to, group: report.groupBy, ...(sp.division ? { division: sp.division } : {}), ...(sp.branch ? { branch: sp.branch } : {}), ...(sp.department ? { department: sp.department } : {}) });
  const total = report.total;
  const select = "h-9 rounded-md border border-input bg-background px-2 text-sm";
  const cell = "px-2 py-2 text-center tabular-nums";
  const label = (row: ReportRow) => (row.key === "none" ? t("notSet") : row.label);

  return (
    <div className="space-y-5">
      <Link href="/tasks" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowRight className="h-4 w-4 ltr:rotate-180" />{t("back")}</Link>
      <PageHeader title={t("title")} description={t("subtitle")} icon={BarChart3}>
        <a href={`/api/tenant/tasks/report?${query}`} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />{t("excel")}</a>
      </PageHeader>

      <form method="get" className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-3">
        <label className="text-xs text-muted-foreground">{t("from")}<input type="date" name="from" defaultValue={report.from} className={`${select} block`} dir="ltr" /></label>
        <label className="text-xs text-muted-foreground">{t("to")}<input type="date" name="to" defaultValue={report.to} className={`${select} block`} dir="ltr" /></label>
        <label className="text-xs text-muted-foreground">{t("groupBy")}
          <select name="group" defaultValue={report.groupBy} className={`${select} block`}>
            {REPORT_GROUPS.map((g) => <option key={g} value={g}>{t(`group_${g}`)}</option>)}
          </select>
        </label>
        {divisions.length > 0 && (
          <select name="division" defaultValue={sp.division ?? ""} className={select} aria-label={t("allDivisions")}>
            <option value="">{t("allDivisions")}</option>
            {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <select name="branch" defaultValue={sp.branch ?? ""} className={select} aria-label={t("allBranches")}>
          <option value="">{t("allBranches")}</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select name="department" defaultValue={sp.department ?? ""} className={select} aria-label={t("allDepartments")}>
          <option value="">{t("allDepartments")}</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <button type="submit" className="h-9 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted">{t("apply")}</button>
      </form>

      <StatGrid columns={4}>
        <StatCard label={t("assigned")} value={total.assigned} />
        <StatCard label={t("completionRate")} value={total.completionRate === null ? 0 : Math.round(total.completionRate * 100)} suffix="%" tone="success" hint={t("completedOf", { done: total.completed, notDone: total.notCompleted })} />
        <StatCard label={t("onTimeRate")} value={total.onTimeRate === null ? 0 : Math.round(total.onTimeRate * 100)} suffix="%" tone="info" hint={t("lateCount", { count: total.late })} />
        <StatCard label={t("overdue")} value={total.overdue} tone="danger" hint={t("openCount", { count: total.open })} />
      </StatGrid>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          {report.rows.length === 0 ? (
            <div className="p-6"><EmptyState title={t("empty")} icon={BarChart3} /></div>
          ) : (
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-start">{t(`group_${report.groupBy}`)}</th>
                  {(["assigned", "completed", "notCompleted", "open", "overdue", "onTime", "late", "changesRequested", "completionRate", "onTimeRate", "avgHours"] as const).map((k) => <th key={k} className="px-2 py-2 text-center">{t(k)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {[...report.rows, total].map((row, i) => (
                  <tr key={row.key + i} className={row.key === "total" ? "bg-muted/40 font-bold" : ""}>
                    <td className="px-3 py-2">{row.key === "total" ? t("total") : label(row)}{row.code && <span className="ms-1 text-xs text-muted-foreground">#{row.code}</span>}</td>
                    <td className={cell}>{row.assigned}</td>
                    <td className={`${cell} text-emerald-700`}>{row.completed}</td>
                    <td className={`${cell} text-orange-700`}>{row.notCompleted}</td>
                    <td className={cell}>{row.open}</td>
                    <td className={`${cell} ${row.overdue ? "text-destructive" : ""}`}>{row.overdue}</td>
                    <td className={cell}>{row.onTime}</td>
                    <td className={cell}>{row.late}</td>
                    <td className={cell}>{row.changesRequested}</td>
                    <td className={cell}>{pct(row.completionRate)}</td>
                    <td className={cell}>{pct(row.onTimeRate)}</td>
                    <td className={cell}>{row.avgHours === null ? "—" : row.avgHours.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">{t("footnote")}</p>
    </div>
  );
}
