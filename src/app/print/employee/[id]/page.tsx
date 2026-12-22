/** /print/employee/[id] — the employee's whole file on paper, also after they leave. */
import { getLocale, getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { canRunInvestigations } from "@/lib/hr/investigations";
import { penaltyLabel } from "@/lib/hr/penalty-policy";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { PrintRows, PrintShell } from "@/components/print/PrintShell";
import { formatDayKey } from "@/lib/time/tenant-time";
import { displayDocumentType, displayWarningType } from "@/lib/locale-display";
import { getStatusLabel } from "@/lib/status-labels";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return { title: (await getTranslations("employeeFile"))("title"), robots: { index: false } };
}

function Section({ title, rows, empty }: { title: string; rows: string[][]; empty: string }) {
  return (
    <section className="mb-5">
      <h2 className="mb-1 text-sm font-bold text-[#0B2545]">{title}</h2>
      {rows.length === 0 ? <p className="text-xs text-neutral-500">{empty}</p> : (
        <table className="w-full border-collapse text-[12px]"><tbody>{rows.map((r, i) => <tr key={i} className="break-inside-avoid border-b border-neutral-200">{r.map((c, j) => <td key={j} className="py-1.5 pe-3 align-top">{c}</td>)}</tr>)}</tbody></table>
      )}
    </section>
  );
}

export default async function PrintEmployeeFile({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const companyId = session.tenantId;
  if (!(await canRunInvestigations({ companyId, userId: session.sub, role: session.role, email: session.email }))) return <NoAccess />;
  const id = (await params).id;
  const employee = await db.employee.findFirst({ where: { id, companyId, deletedAt: null }, include: { branch: { select: { name: true } }, department: { select: { name: true } }, division: { select: { name: true } }, tenant: { select: { name: true } } } });
  if (!employee) return <NoAccess />;
  const where = { companyId, employeeId: id };
  const [documents, contracts, warnings, penalties, investigations, leaves, attendance, payslips, t, tp, ti, locale] = await Promise.all([
    db.employeeDocument.findMany({ where, orderBy: { createdAt: "asc" } }),
    db.employeeContract.findMany({ where, orderBy: { startDate: "asc" } }),
    db.employeeWarning.findMany({ where, orderBy: { date: "asc" } }),
    db.penaltyCase.findMany({ where: { ...where, status: { not: "PENDING" } }, orderBy: { occurredOn: "asc" } }),
    db.investigation.findMany({ where, orderBy: { number: "asc" } }),
    db.leaveRequest.findMany({ where: { ...where, status: "APPROVED" }, include: { leaveType: { select: { name: true } } }, orderBy: { startDate: "asc" } }),
    db.attendanceDay.groupBy({ by: ["status"], where, _count: { _all: true } }),
    db.payrollRunLine.findMany({ where: { ...where, payrollRun: { status: { in: ["APPROVED", "LOCKED"] } } }, include: { payrollRun: { select: { year: true, month: true } } }, orderBy: { createdAt: "asc" } }),
    getTranslations("employeeFile"), getTranslations("print"), getTranslations("investigations"), getLocale(),
  ]);
  const arabic = locale === "ar";
  const lc = arabic ? "ar-EG-u-nu-latn" : "en-GB";
  const day = (d: Date | null) => (d ? formatDayKey(d, lc, { day: "numeric", month: "long", year: "numeric" }) : "—");
  const empty = t("empty");
  return (
    <PrintShell locale={locale} companyName={employee.tenant.name} title={t("title")} subtitle={`${(arabic && employee.arabicName) || employee.fullName} · #${employee.employeeCode}`} printLabel={tp("download")} printHint={tp("downloadHint")}>
      <section className="mb-5 grid grid-cols-2 gap-x-8 rounded-lg border border-neutral-200 p-3">
        <PrintRows rows={[[t("jobTitle"), employee.jobTitle ?? "—"], [t("nationalId"), employee.nationalId ?? "—"], [t("phone"), employee.phone ?? "—"], [t("place"), [employee.division?.name, employee.branch?.name, employee.department?.name].filter(Boolean).join(" · ") || "—"]]} />
        <PrintRows rows={[[t("status"), getStatusLabel(employee.status, locale)], [t("startDate"), day(employee.startDate)], [t("endDate"), day(employee.endDate)]]} />
      </section>
      <Section title={t("contracts")} empty={empty} rows={contracts.map((c) => [day(c.startDate), day(c.endDate), getStatusLabel(c.status, locale)])} />
      <Section title={t("documents")} empty={empty} rows={documents.map((d) => [displayDocumentType(d.documentType, locale, d.customName), d.documentNumber ?? "", day(d.createdAt)])} />
      <Section title={t("attendance")} empty={empty} rows={attendance.map((a) => [getStatusLabel(a.status, locale), String(a._count._all)])} />
      <Section title={t("leaves")} empty={empty} rows={leaves.map((l) => [l.leaveType.name, `${day(l.startDate)} — ${day(l.endDate)}`, String(l.daysCount)])} />
      <Section title={t("warnings")} empty={empty} rows={warnings.map((w) => [day(w.date), displayWarningType(w.type, locale), w.reason ?? "", w.actionTaken ?? ""])} />
      <Section title={t("penalties")} empty={empty} rows={penalties.map((p) => [day(p.occurredOn), p.title, penaltyLabel(p.days, arabic), getStatusLabel(p.status, locale)])} />
      <Section title={ti("title")} empty={empty} rows={investigations.map((i) => [`#${i.number}`, day(i.occurredOn), i.title, i.status === "OPEN" ? ti("open") : ti(`outcome_${i.outcome ?? "NO_ACTION"}` as never), i.outcomeNotes ?? ""])} />
      <Section title={t("payslips")} empty={empty} rows={payslips.map((p) => [`${p.payrollRun.month}/${p.payrollRun.year}`, p.netAmount.toLocaleString(lc)])} />
    </PrintShell>
  );
}
