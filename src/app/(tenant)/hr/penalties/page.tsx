/** /hr/penalties — penalty cases waiting for HR, their history, and the company's penalty policy. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Download, FileText, Gavel, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { MAX_PENALTY_DAYS, penaltyLabel } from "@/lib/hr/penalty-policy";
import { formatDayKey, tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { deletePolicyItemAction, addSuggestedPolicyAction as addSuggestedPolicy } from "./actions";
import { DecideCaseForm, DeductForm, NewCaseForm, PolicyItemForm, UploadFileForm, UploadSheetForm } from "./PenaltyForms";

export const dynamic = "force-dynamic";

export default async function PenaltiesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const companyId = session.tenantId;
  const access = await evaluatePermission({ companyId, userId: session.sub, legacyRole: session.role, permission: "payroll.manage" });
  if (!access.allowed) return <NoAccess />;
  const tab = (await searchParams).tab === "policy" ? "policy" : "cases";
  const [t, locale] = await Promise.all([getTranslations("penalties"), getLocale()]);
  const arabic = locale === "ar";
  const dtLocale = arabic ? "ar-EG-u-nu-latn" : "en-GB";
  const [cases, items, settings, employees, runs, today] = await Promise.all([
    db.penaltyCase.findMany({ where: { companyId }, include: { employee: { select: { fullName: true, arabicName: true, employeeCode: true } } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 200 }),
    db.penaltyPolicyItem.findMany({ where: { companyId }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] }),
    db.companySettings.findUnique({ where: { companyId }, select: { penaltyPolicyFileId: true } }),
    db.employee.findMany({ where: { companyId, deletedAt: null, status: "ACTIVE" }, select: { id: true, fullName: true, arabicName: true, employeeCode: true }, orderBy: { fullName: "asc" }, take: 5000 }),
    db.payrollRun.findMany({ where: { companyId, status: { in: ["DRAFT", "REVIEW"] } }, select: { id: true, year: true, month: true }, orderBy: [{ year: "desc" }, { month: "desc" }], take: 12 }),
    getCompanyTimeZone(companyId).then((tz) => tenantToday(tz).ymd),
  ]);
  const askers = new Map((await db.user.findMany({ where: { companyId, id: { in: cases.map((c) => c.requestedById) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const waiting = cases.filter((c) => c.status === "PENDING");
  const closed = cases.filter((c) => c.status !== "PENDING");
  const name = (e: { fullName: string; arabicName: string | null }) => (arabic && e.arabicName) || e.fullName;
  const categories = [...new Set(items.map((i) => i.category))];
  const runOptions = runs.map((r) => ({ id: r.id, label: `${r.month}/${r.year}` }));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle")} icon={Gavel} />
      <nav className="flex flex-wrap gap-x-6 gap-y-2 border-b border-border">
        {(["cases", "policy"] as const).map((x) => (
          <Link key={x} href={x === "cases" ? "/hr/penalties" : "/hr/penalties?tab=policy"} aria-current={tab === x ? "page" : undefined} className={`-mb-px border-b-2 px-1 pb-3 pt-1 text-[15px] font-semibold ${tab === x ? "border-[#1565c0] text-[#1565c0]" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t(x === "cases" ? "tabCases" : "tabPolicy")}{x === "cases" && waiting.length > 0 ? ` (${waiting.length})` : ""}
          </Link>
        ))}
      </nav>

      {tab === "cases" ? (
        <>
          {items.length > 0
            ? <NewCaseForm employees={employees.map((e) => ({ id: e.id, name: `${name(e)} #${e.employeeCode}` }))} items={items.map((i) => ({ id: i.id, title: i.title }))} today={today} />
            : <Card><CardContent className="p-5 text-sm">{t("needPolicy")} <Link href="/hr/penalties?tab=policy" className="font-semibold text-[#1565c0]">{t("tabPolicy")}</Link></CardContent></Card>}
          {waiting.map((c) => (
            <Card key={c.id}>
              <CardContent className="grid gap-5 p-5 md:grid-cols-2">
                <div className="space-y-1.5 text-sm">
                  <p className="text-base font-bold text-foreground">{name(c.employee)} <span className="text-xs font-medium text-muted-foreground">#{c.employee.employeeCode}</span></p>
                  <p className="font-semibold text-foreground">{c.title}</p>
                  <p className="text-muted-foreground">{formatDayKey(c.occurredOn, dtLocale, { weekday: "long", day: "numeric", month: "long" })} · {t("occurrence", { n: c.occurrence })}</p>
                  <p className="text-lg font-bold text-amber-800">{penaltyLabel(c.days, arabic)}</p>
                  {c.details && <p>{c.details}</p>}
                  <p className="text-xs text-muted-foreground">{t("askedBy", { name: askers.get(c.requestedById) ?? "—" })}</p>
                </div>
                <div className="space-y-3">
                  <div className="rounded-xl bg-muted/50 p-3 text-sm">
                    <p className="text-xs font-semibold text-muted-foreground">{t("statement")}</p>
                    <p className="whitespace-pre-line text-foreground">{c.employeeStatement ?? t("noStatement")}</p>
                  </div>
                  <DecideCaseForm id={c.id} needsStatement={!c.employeeStatement} />
                </div>
              </CardContent>
            </Card>
          ))}
          {waiting.length === 0 && <p className="rounded-2xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">{t("noWaiting")}</p>}
          {closed.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base font-bold">{t("history")}</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border">
                {closed.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <div className="min-w-0 flex-1"><p className="font-semibold text-foreground">{name(c.employee)} · {c.title}</p><p className="text-xs text-muted-foreground">{formatDayKey(c.occurredOn, dtLocale, { day: "numeric", month: "long", year: "numeric" })}{c.decisionNotes ? ` · ${c.decisionNotes}` : ""}</p></div>
                    <span className={`font-semibold ${c.status === "APPROVED" ? "text-foreground" : "text-muted-foreground line-through"}`}>{penaltyLabel(c.days, arabic)}</span>
                    {c.status === "REJECTED" ? <span className="text-xs font-semibold text-muted-foreground">{t("rejected")}</span> : c.adjustmentId ? <span className="text-xs font-semibold text-emerald-700">{t("inPayroll")}</span> : c.days > 0 ? <DeductForm id={c.id} runs={runOptions} /> : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <>
          <div className="rounded-2xl border border-amber-300/70 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
            <p className="font-bold">{t("lawTitle", { max: MAX_PENALTY_DAYS })}</p>
            <p>{t("lawBody")}</p>
          </div>
          <Card>
            <CardContent className="grid gap-6 p-5 md:grid-cols-3">
              <div className="space-y-2">
                <p className="text-sm font-medium">{t("downloadTitle")}</p>
                <a href="/api/tenant/hr/penalty-policy" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground"><Download className="h-4 w-4" />{items.length ? t("downloadOwn") : t("downloadSuggested")}</a>
                {items.length > 0 && <a href="/api/tenant/hr/penalty-policy?template=1" className="block text-xs font-semibold text-[#1565c0] hover:underline">{t("downloadSuggested")}</a>}
                <p className="text-xs text-muted-foreground">{t("downloadHint")}</p>
              </div>
              <UploadSheetForm />
              <div className="space-y-2"><UploadFileForm />{settings?.penaltyPolicyFileId && <a href={`/api/attachments/${settings.penaltyPolicyFileId}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-[#1565c0]"><FileText className="h-4 w-4" />{t("currentFile")}</a>}</div>
            </CardContent>
          </Card>
          {items.length === 0 ? (
            <Card><CardContent className="space-y-3 p-6 text-center"><p className="text-sm text-muted-foreground">{t("emptyPolicy")}</p><form action={addSuggestedPolicy}><button type="submit" className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">{t("useSuggested")}</button></form></CardContent></Card>
          ) : categories.map((category) => (
            <Card key={category}>
              <CardHeader className="pb-1"><CardTitle className="text-base font-bold">{category}</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border">
                {items.filter((i) => i.category === category).map((i) => (
                  <div key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                    <p className="min-w-[14rem] flex-1 text-sm font-semibold text-foreground">{i.title}</p>
                    <p className="text-sm text-muted-foreground">{i.steps.map((s) => penaltyLabel(s, arabic)).join(" ← ")}</p>
                    <PolicyItemForm item={i} />
                    <form action={deletePolicyItemAction}><input type="hidden" name="id" value={i.id} /><button type="submit" aria-label={`${t("delete")} ${i.title}`} className="flex h-9 w-9 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></button></form>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
          <PolicyItemForm />
          <p className="text-sm text-muted-foreground">{t("attendanceNote")} <Link href="/settings/attendance-rules" className="font-semibold text-[#1565c0]">{t("attendanceLink")}</Link></p>
        </>
      )}
    </div>
  );
}
