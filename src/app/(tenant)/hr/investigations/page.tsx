/** /hr/investigations — refer an employee, and every investigation the company has run. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FileSearch } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { canRunInvestigations } from "@/lib/hr/investigations";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { formatDayKey, tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { OpenForm } from "./InvestigationForms";

export const dynamic = "force-dynamic";

export default async function InvestigationsPage({ searchParams }: { searchParams: Promise<{ employee?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const companyId = session.tenantId;
  if (!(await canRunInvestigations({ companyId, userId: session.sub, role: session.role, email: session.email }))) return <NoAccess />;
  const preselect = (await searchParams).employee;
  const [t, locale, rows, employees, today] = await Promise.all([
    getTranslations("investigations"), getLocale(),
    db.investigation.findMany({ where: { companyId }, include: { employee: { select: { fullName: true, arabicName: true, employeeCode: true, status: true } }, entries: { select: { kind: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: [{ status: "asc" }, { number: "desc" }], take: 300 }),
    db.employee.findMany({ where: { companyId, deletedAt: null, status: "ACTIVE" }, select: { id: true, fullName: true, arabicName: true, employeeCode: true }, orderBy: { fullName: "asc" }, take: 5000 }),
    getCompanyTimeZone(companyId).then((tz) => tenantToday(tz).ymd),
  ]);
  const arabic = locale === "ar";
  const lc = arabic ? "ar-EG-u-nu-latn" : "en-GB";
  const name = (e: { fullName: string; arabicName: string | null }) => (arabic && e.arabicName) || e.fullName;
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle")} icon={FileSearch} />
      <Card>
        <details open={Boolean(preselect) || rows.length === 0}>
          <summary className="cursor-pointer px-5 py-4 text-base font-bold text-foreground">{t("newCase")}</summary>
          <CardContent className="border-t border-border pt-5"><OpenForm employees={employees.map((e) => ({ id: e.id, name: `${name(e)} #${e.employeeCode}` }))} today={today} preselect={preselect} /></CardContent>
        </details>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base font-bold">{t("all")}</CardTitle></CardHeader>
        <CardContent className="p-0">
          {rows.length === 0 ? <p className="px-5 pb-6 text-sm text-muted-foreground">{t("none")}</p> : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/hr/investigations/${r.id}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-muted/40">
                    <span className="w-12 shrink-0 text-sm font-bold tabular-nums text-muted-foreground">#{r.number}</span>
                    <span className="min-w-0 flex-1"><span className="block font-bold text-foreground">{name(r.employee)}{r.employee.status === "LEFT" ? ` (${t("left")})` : ""}</span><span className="block text-sm text-muted-foreground">{r.title} · {formatDayKey(r.occurredOn, lc, { day: "numeric", month: "long", year: "numeric" })}</span></span>
                    <span className={`text-sm font-semibold ${r.status === "OPEN" ? "text-amber-800" : "text-muted-foreground"}`}>{r.status === "OPEN" ? t(r.entries[0]?.kind === "ANSWER" ? "newAnswer" : "open") : t(`outcome_${r.outcome ?? "NO_ACTION"}` as never)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
