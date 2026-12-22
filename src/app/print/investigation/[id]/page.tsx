/** /print/investigation/[id] — محضر تحقيق: the whole record with places to sign. */
import { getLocale, getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { investigationForHr } from "@/lib/hr/investigation-view";
import { penaltyLabel } from "@/lib/hr/penalty-policy";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { PrintRows, PrintShell } from "@/components/print/PrintShell";
import { formatDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return { title: (await getTranslations("investigations"))("recordTitle"), robots: { index: false } };
}

export default async function PrintInvestigation({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const found = await investigationForHr({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email }, (await params).id);
  if (!found) return <NoAccess />;
  const { row, penalty, name } = found;
  const [t, tp, locale, timeZone, tenant] = await Promise.all([getTranslations("investigations"), getTranslations("print"), getLocale(), getCompanyTimeZone(session.tenantId), db.tenant.findUnique({ where: { id: session.tenantId }, select: { name: true } })]);
  const arabic = locale === "ar";
  const lc = arabic ? "ar-EG-u-nu-latn" : "en-GB";
  const day = (d: Date | null) => (d ? formatDayKey(d, lc, { day: "numeric", month: "long", year: "numeric" }) : "—");
  const e = row.employee;
  return (
    <PrintShell locale={locale} companyName={tenant?.name ?? ""} title={t("recordTitle")} subtitle={t("caseNumber", { n: row.number })} printLabel={tp("download")} printHint={tp("downloadHint")}>
      <section className="mb-4 grid grid-cols-2 gap-x-8 rounded-lg border border-neutral-200 p-3">
        <PrintRows rows={[[t("employee"), (arabic && e.arabicName) || e.fullName], [t("code"), e.employeeCode], [t("jobTitle"), e.jobTitle ?? "—"], [t("nationalId"), e.nationalId ?? "—"]]} />
        <PrintRows rows={[[t("occurredOn"), day(row.occurredOn)], [t("discoveredOn"), day(row.discoveredOn)], [t("openedOn"), formatDateTime(row.createdAt, lc, timeZone)], [t("openedBy"), name(row.openedById)]]} />
      </section>
      <h2 className="text-sm font-bold">{row.title}</h2>
      {row.details && <p className="mb-4 whitespace-pre-wrap text-sm">{row.details}</p>}
      <h2 className="mb-2 mt-4 text-sm font-bold">{t("statements")}</h2>
      <ol className="space-y-3">
        {row.entries.map((x) => (
          <li key={x.id} className="break-inside-avoid border-s-2 border-neutral-300 ps-3 text-sm">
            <p><b>{t(`entry_${x.kind}` as never)}{x.speaker ? `: ${x.speaker}` : ""}</b>{x.attachmentId ? ` (${t("evidence")})` : ""}</p>
            <p className="whitespace-pre-wrap">{x.text}</p>
            <p className="text-xs text-neutral-500">{name(x.authorId)} · {formatDateTime(x.createdAt, lc, timeZone)}</p>
          </li>
        ))}
      </ol>
      {row.suspendedFrom && row.suspendedUntil && <p className="mt-4 text-sm"><b>{t("suspension")}:</b> {t("suspendedRange", { from: day(row.suspendedFrom), until: day(row.suspendedUntil) })}</p>}
      <h2 className="mb-1 mt-4 text-sm font-bold">{t("decision")}</h2>
      <p className="text-sm">{row.status === "OPEN" ? t("open") : `${t(`outcome_${row.outcome ?? "NO_ACTION"}` as never)} — ${row.outcomeNotes ?? ""}`}</p>
      {penalty && <p className="text-sm">{penalty.title} · {penaltyLabel(penalty.days, arabic)} · {t(`penalty_${penalty.status}` as never)}</p>}
      <div className="mt-12 grid grid-cols-3 gap-8 break-inside-avoid text-center text-sm">{["signEmployee", "signInvestigator", "signManager"].map((k) => <p key={k} className="border-t border-neutral-400 pt-2">{t(k as never)}</p>)}</div>
    </PrintShell>
  );
}
