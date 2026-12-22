/** /print/payroll/[runId] — the whole payroll run as a printable sheet (PDF). */
import { formatDayKey } from "@/lib/time/tenant-time";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { PrintShell } from "@/components/print/PrintShell";
import { getStatusLabel } from "@/lib/status-labels";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("print");
  return { title: t("payrollTitle"), robots: { index: false } };
}

export default async function PrintPayrollPage({ params }: { params: Promise<{ runId: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId || session.role === "EMPLOYEE" || session.role === "BRANCH_MANAGER") return <NoAccess />;
  const allowed = await evaluatePermission({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "payroll.view" });
  if (!allowed.allowed) return <NoAccess />;
  const run = await db.payrollRun.findFirst({
    where: { id: (await params).runId, companyId: session.tenantId },
    include: {
      lines: { include: { employee: { select: { fullName: true, arabicName: true, employeeCode: true, branch: { select: { name: true } } } } } },
      tenant: { select: { name: true, settings: { select: { currency: true } } } },
    },
  });
  if (!run) return <NoAccess />;
  const locale = await getLocale();
  const t = await getTranslations("print");
  const n = (v: number) => formatNumber(Math.round(v));
  const rows = run.lines
    .map((l) => ({
      code: l.employee.employeeCode,
      name: (locale === "ar" ? l.employee.arabicName : null) || l.employee.fullName,
      branch: l.employee.branch?.name ?? "",
      base: l.baseSalary,
      overtime: l.overtimePay,
      additions: l.grossAdditions - l.overtimePay + l.ruleIncentives + l.statutoryCompanyPaid,
      deductions: l.absenceDeduction + l.lateDeduction + l.ruleDeductions + l.grossDeductions,
      insurance: l.insuranceEmployee,
      tax: l.incomeTax + l.martyrsFund,
      net: l.netAmount,
    }))
    .sort((a, b) => a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name));
  const sum = (k: keyof (typeof rows)[number]) => rows.reduce((s, r) => s + (r[k] as number), 0);
  const cols = ["base", "overtime", "additions", "deductions", "insurance", "tax", "net"] as const;
  const period = new Date(Date.UTC(run.year, run.month - 1, 1)).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) + ((run.periodStart && run.periodEnd) ? ` (${formatDayKey(run.periodStart, locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "numeric" })} – ${formatDayKey(run.periodEnd, locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "numeric" })})` : "");
  return (
    <PrintShell landscape locale={locale} companyName={run.tenant.name} title={t("payrollTitle")} subtitle={`${period} · ${getStatusLabel(run.status, locale)} · ${run.tenant.settings?.currency ?? "EGP"}`} printLabel={t("download")} printHint={t("downloadHint")}>
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="bg-[#0B2545] text-white">
            <th className="p-1.5 text-start">{t("code")}</th>
            <th className="p-1.5 text-start">{t("employee")}</th>
            <th className="p-1.5 text-start">{t("branch")}</th>
            {cols.map((c) => <th key={c} className="p-1.5 text-end">{t(`col_${c}`)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.code + i} className="border-b border-neutral-200 even:bg-neutral-50">
              <td className="p-1.5 tabular-nums">{r.code}</td>
              <td className="p-1.5">{r.name}</td>
              <td className="p-1.5">{r.branch}</td>
              {cols.map((c) => <td key={c} className={`p-1.5 text-end tabular-nums ${c === "net" ? "font-bold" : ""}`}>{n(r[c])}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[#0B2545] font-bold">
            <td className="p-1.5" colSpan={3}>{t("totalCount", { count: rows.length })}</td>
            {cols.map((c) => <td key={c} className="p-1.5 text-end tabular-nums">{n(sum(c))}</td>)}
          </tr>
        </tfoot>
      </table>
      <footer className="mt-10 grid grid-cols-3 gap-10 text-xs text-neutral-600">
        <p className="border-t border-neutral-400 pt-1">{t("signaturePreparedBy")}</p>
        <p className="border-t border-neutral-400 pt-1">{t("signatureHr")}</p>
        <p className="border-t border-neutral-400 pt-1">{t("signatureManager")}</p>
      </footer>
    </PrintShell>
  );
}
