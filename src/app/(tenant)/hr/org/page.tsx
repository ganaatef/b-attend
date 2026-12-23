/** /hr/org — who reports to whom, choosing direct managers, ready-made structures. */
import { getLocale, getTranslations } from "next-intl/server";
import { GitFork, ChevronDown } from "lucide-react";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { loadChart, peopleUnder } from "@/lib/org/reporting";
import { STRUCTURES } from "@/lib/org/structures";
import { AssignManager, ApplyStructure } from "./OrgClient";

export const dynamic = "force-dynamic";

/** Leaves drawn under one manager; the rest are counted. */
const LEAVES = 12;

export default async function OrgPage() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const companyId = session.tenantId;
  const allowed = await evaluatePermission({ companyId, userId: session.sub, legacyRole: session.role, permission: "departments.manage" });
  if (!allowed.allowed) return <NoAccess />;
  const t = await getTranslations("orgStructure");
  const locale = (await getLocale()) === "en" ? "en" : "ar";
  const [chart, employees, tenant] = await Promise.all([
    loadChart(companyId),
    db.employee.findMany({
      where: { companyId, deletedAt: null, status: { not: "LEFT" } },
      select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, branch: { select: { name: true } }, department: { select: { name: true } } },
      orderBy: { fullName: "asc" },
    }),
    db.tenant.findUnique({ where: { id: companyId }, select: { businessType: true } }),
  ]);
  const people = new Map(employees.map((e) => [e.id, { id: e.id, name: (locale === "ar" && e.arabicName) || e.fullName, code: e.employeeCode, title: e.jobTitle, place: [e.branch?.name, e.department?.name].filter(Boolean).join(" · ") }]));
  type Person = NonNullable<ReturnType<typeof people.get>>;
  const reports = (id: string) => (chart.reportsOf.get(id) ?? []).flatMap((x) => people.get(x) ?? []).sort((a, b) => (chart.reportsOf.has(b.id) ? 1 : 0) - (chart.reportsOf.has(a.id) ? 1 : 0) || a.name.localeCompare(b.name, locale));
  const roots = employees.filter((e) => !chart.bossOf.has(e.id)).map((e) => people.get(e.id)!);
  const heads = roots.filter((p) => chart.reportsOf.has(p.id)).sort((a, b) => peopleUnder(chart, b.id).length - peopleUnder(chart, a.id).length);
  const alone = roots.filter((p) => !chart.reportsOf.has(p.id));

  const line = (p: Person) => (
    <span className="min-w-0 flex-1">
      <Link href={`/employees/${p.id}`} className="font-medium text-foreground hover:underline">{p.name}</Link>
      <span className="block text-xs text-muted-foreground">{[p.title, p.place].filter(Boolean).join(" · ")}{chart.chosen.has(p.id) ? ` · ${t("chosen")}` : ""}</span>
    </span>
  );
  const leaves = (list: Person[]) => (
    <>
      {list.slice(0, LEAVES).map((p) => <li key={p.id} className="flex items-center gap-2 py-1.5 ps-6 text-sm">{line(p)}</li>)}
      {list.length > LEAVES && <li className="py-1.5 ps-6 text-xs text-muted-foreground">{t("more", { count: list.length - LEAVES })}</li>}
    </>
  );
  const node = (p: Person, depth: number): React.ReactNode => {
    const below = reports(p.id);
    const managers = below.filter((x) => chart.reportsOf.has(x.id));
    return (
      <li key={p.id}>
        <details open={depth < 2} className="group/node">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-1 text-sm hover:bg-muted [&::-webkit-details-marker]:hidden">
            <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-muted-foreground transition-transform rtl:rotate-90 [details[open]>summary>&]:rotate-0" />
            {line(p)}
            <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground">{t("people", { count: peopleUnder(chart, p.id).length })}</span>
          </summary>
          <ul className="ms-3 border-s border-border ps-2">
            {managers.map((x) => node(x, depth + 1))}
            {leaves(below.filter((x) => !chart.reportsOf.has(x.id)))}
          </ul>
        </details>
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle")} icon={GitFork} />
      <Card className="border-border p-4 sm:p-5">
        <h2 className="text-base font-semibold text-foreground">{t("tree")}</h2>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">{t("how")}</p>
        {employees.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("empty")}</p> : <ul className="mt-3">{heads.map((p) => node(p, 0))}</ul>}
        {alone.length > 0 && (
          <div className="mt-4 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-foreground">{t("top")} ({alone.length})</h3>
            <p className="text-xs text-muted-foreground">{t("topHint")}</p>
            <ul>{leaves(alone)}</ul>
          </div>
        )}
      </Card>
      <AssignManager people={[...people.values()].map((p) => ({ ...p, manager: people.get(chart.bossOf.get(p.id) ?? "")?.name ?? null }))} />
      <Card className="border-border p-4 sm:p-5">
        <h2 className="text-base font-semibold text-foreground">{t("templates")}</h2>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">{t("templatesHint")}</p>
        <div className="mt-3 divide-y divide-border">
          {[...STRUCTURES].sort((a, b) => Number(b.businessTypes.includes(tenant?.businessType ?? "OTHER")) - Number(a.businessTypes.includes(tenant?.businessType ?? "OTHER"))).map((s, i) => (
            <details key={s.key} open={i === 0} className="py-3">
              <summary className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-semibold text-foreground">
                {s.name[locale]}
                {tenant && s.businessTypes.includes(tenant.businessType) && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{t("suggested")}</span>}
              </summary>
              <p className="mt-2 text-sm"><span className="text-muted-foreground">{t("chain")}: </span>{s.chain.map((c) => c[locale]).join(locale === "ar" ? " ← " : " → ")}</p>
              <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {s.divisions.map((d) => <div key={d.name.en}><dt className="font-medium">{d.name[locale]}</dt><dd className="text-muted-foreground">{d.departments.map((x) => x.name[locale]).join(locale === "ar" ? "، " : ", ")}</dd></div>)}
              </dl>
              <ApplyStructure id={s.key} />
            </details>
          ))}
        </div>
      </Card>
    </div>
  );
}
