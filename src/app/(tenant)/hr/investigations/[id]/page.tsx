/** /hr/investigations/[id] — questions and answers, suspension, and the decision. */
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FileDown, FileSearch, Paperclip } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { MAX_SUSPENSION_DAYS, START_WITHIN_DAYS } from "@/lib/hr/investigations";
import { investigationForHr } from "@/lib/hr/investigation-view";
import { penaltyLabel } from "@/lib/hr/penalty-policy";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { addDaysYmd, formatDayKey, tenantToday, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { formatDateTime } from "@/lib/utils";
import { CloseForm, EntryForm, SuspendForm } from "../InvestigationForms";

export const dynamic = "force-dynamic";

export default async function InvestigationPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const companyId = session.tenantId;
  const found = await investigationForHr({ companyId, userId: session.sub, role: session.role, email: session.email }, (await params).id);
  if (!found) notFound();
  const { row, penalty, name } = found;
  const [t, locale, timeZone, items] = await Promise.all([getTranslations("investigations"), getLocale(), getCompanyTimeZone(companyId), db.penaltyPolicyItem.findMany({ where: { companyId }, select: { id: true, title: true }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] })]);
  const arabic = locale === "ar";
  const lc = arabic ? "ar-EG-u-nu-latn" : "en-GB";
  const day = (d: Date) => formatDayKey(d, lc, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const today = tenantToday(timeZone).ymd;
  const from = row.suspendedFrom ? ymdFromDayKey(row.suspendedFrom) : null;
  const until = row.suspendedUntil ? ymdFromDayKey(row.suspendedUntil) : null;
  const lateStart = tenantYmd(row.createdAt, timeZone) > addDaysYmd(ymdFromDayKey(row.discoveredOn), START_WITHIN_DAYS);
  const finishBy = new Date(row.createdAt); finishBy.setMonth(finishBy.getMonth() + 3);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={`${t("caseNumber", { n: row.number })}: ${row.title}`} description={`${(arabic && row.employee.arabicName) || row.employee.fullName} #${row.employee.employeeCode}`} icon={FileSearch} back={{ href: "/hr/investigations", label: t("all") }}>
        <a href={`/print/investigation/${row.id}`} target="_blank" rel="noopener" className="ba-action"><FileDown className="h-3.5 w-3.5" />{t("record")}</a>
      </PageHeader>
      <Card>
        <CardContent className="space-y-2 p-5 text-sm">
          <p><b>{t("occurredOn")}:</b> {day(row.occurredOn)}</p>
          <p><b>{t("discoveredOn")}:</b> {day(row.discoveredOn)}</p>
          <p><b>{t("openedBy")}:</b> {name(row.openedById)} · {formatDateTime(row.createdAt, lc, timeZone)}</p>
          {row.details && <p className="whitespace-pre-line pt-1">{row.details}</p>}
          {lateStart && <p className="font-semibold text-amber-800">{t("lateStart")}</p>}
          {row.status === "OPEN" && <p className={finishBy < new Date() ? "font-semibold text-amber-800" : "text-muted-foreground"}>{t("finishBy", { date: formatDateTime(finishBy, lc, timeZone).split(/[,،]/)[0] })}</p>}
          <Link href={`/employees/${row.employeeId}`} className="inline-block font-semibold text-[#1565c0] hover:underline">{t("openFile")}</Link>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base font-bold">{t("statements")}</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          {row.entries.length === 0 && <p className="text-sm text-muted-foreground">{t("noStatements")}</p>}
          <ol className="space-y-3">
            {row.entries.map((e) => (
              <li key={e.id} className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${e.kind === "ANSWER" ? "ms-auto bg-[#1565c0]/10" : "bg-muted/60"}`}>
                <p className="text-xs font-semibold text-muted-foreground">{t(`entry_${e.kind}` as never)}{e.speaker ? `: ${e.speaker}` : ""}</p>
                <p className="whitespace-pre-line text-foreground">{e.text}</p>
                {e.attachmentId && <a href={`/api/attachments/${e.attachmentId}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1565c0]"><Paperclip className="h-3.5 w-3.5" />{t("evidence")}</a>}
                <p className="mt-1 text-xs text-muted-foreground">{name(e.authorId)} · {formatDateTime(e.createdAt, lc, timeZone)}</p>
              </li>
            ))}
          </ol>
          {row.status === "OPEN" && <div className="border-t border-border pt-4"><EntryForm id={row.id} /></div>}
        </CardContent>
      </Card>
      {(row.status === "OPEN" || from) && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base font-bold">{t("suspension")}</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {from && until && <p className="font-semibold text-foreground">{t("suspendedRange", { from: day(row.suspendedFrom!), until: day(row.suspendedUntil!) })}</p>}
            {row.status === "OPEN" && <SuspendForm id={row.id} from={from} until={until} today={today} max={from ? addDaysYmd(from, MAX_SUSPENSION_DAYS - 1) : null} />}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base font-bold">{t("decision")}</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {row.status === "OPEN" ? <CloseForm id={row.id} items={items} /> : (
            <>
              <p className="font-bold text-foreground">{t(`outcome_${row.outcome ?? "NO_ACTION"}` as never)}</p>
              <p className="whitespace-pre-line">{row.outcomeNotes}</p>
              {penalty && <p>{penalty.title} · {penaltyLabel(penalty.days, arabic)} · <Link href="/hr/penalties" className="font-semibold text-[#1565c0] hover:underline">{t(`penalty_${penalty.status}` as never)}</Link></p>}
              <p className="text-xs text-muted-foreground">{name(row.closedById)} · {row.closedAt ? formatDateTime(row.closedAt, lc, timeZone) : ""}</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
