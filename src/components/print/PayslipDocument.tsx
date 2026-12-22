import { formatDayKey } from "@/lib/time/tenant-time";
import { getTranslations } from "next-intl/server";
import { formatCurrency } from "@/lib/utils";
import type { Payslip } from "@/lib/print/payslip";
import { PrintRows, PrintShell } from "./PrintShell";

/** A printable payslip (one employee, one month). */
export async function PayslipDocument({ slip, locale }: { slip: Payslip; locale: string }) {
  const t = await getTranslations("print");
  const currency = slip.tenant.settings?.currency ?? "EGP";
  const money = (n: number) => formatCurrency(n, currency, locale === "ar" ? "ar-EG" : "en-GB");
  const name = (locale === "ar" ? slip.employee.arabicName : null) || slip.employee.fullName;
  const period = new Date(Date.UTC(slip.payrollRun.year, slip.payrollRun.month - 1, 1)).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) + ((slip.payrollRun.periodStart && slip.payrollRun.periodEnd) ? ` (${formatDayKey(slip.payrollRun.periodStart, locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "numeric" })} – ${formatDayKey(slip.payrollRun.periodEnd, locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "numeric" })})` : "");
  const otherAdditions = slip.grossAdditions - slip.overtimePay;
  const earnings: Array<[string, number]> = ([
    [t("basic"), slip.baseSalary],
    [t("overtime"), slip.overtimePay],
    [t("otherAdditions"), otherAdditions],
    [t("incentives"), slip.ruleIncentives],
    [t("paidByCompany"), slip.statutoryCompanyPaid],
  ] as Array<[string, number]>).filter(([, v]) => v > 0);
  const deductions: Array<[string, number]> = ([
    [t("absence"), slip.absenceDeduction],
    [t("late"), slip.lateDeduction],
    [t("penalties"), slip.ruleDeductions],
    [t("otherDeductions"), slip.grossDeductions],
    [t("insurance"), slip.insuranceEmployee],
    [t("tax"), slip.incomeTax],
    [t("martyrs"), slip.martyrsFund],
  ] as Array<[string, number]>).filter(([, v]) => v > 0);
  const totalEarnings = earnings.reduce((s, [, v]) => s + v, 0);
  const totalDeductions = deductions.reduce((s, [, v]) => s + v, 0);
  return (
    <PrintShell locale={locale} companyName={slip.tenant.name} title={t("payslipTitle")} subtitle={period} printLabel={t("download")} printHint={t("downloadHint")}>
      <section className="mb-5 grid grid-cols-2 gap-x-8 rounded-lg border border-neutral-200 p-3">
        <PrintRows rows={[[t("employee"), name], [t("code"), slip.employee.employeeCode]]} />
        <PrintRows rows={[[t("branch"), slip.employee.branch?.name ?? "—"], [t("jobTitle"), slip.employee.jobTitle ?? "—"]]} />
      </section>
      <section className="mb-5 grid grid-cols-4 gap-2 text-center">
        {[
          [t("presentDays"), slip.presentDays],
          [t("absentDays"), slip.absentDays],
          [t("leaveDays"), slip.leaveDays],
          [t("overtimeHours"), Number(slip.overtimeHours).toFixed(1)],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-lg bg-neutral-100 p-2">
            <p className="text-xs text-neutral-500">{label}</p>
            <p className="text-base font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </section>
      <section className="grid grid-cols-2 gap-6">
        <div>
          <h2 className="mb-1 text-sm font-bold text-emerald-800">{t("earnings")}</h2>
          <PrintRows rows={earnings.map(([l, v]) => [l, money(v)])} />
          <p className="mt-1 flex justify-between font-bold"><span>{t("total")}</span><span className="tabular-nums">{money(totalEarnings)}</span></p>
        </div>
        <div>
          <h2 className="mb-1 text-sm font-bold text-red-800">{t("deductions")}</h2>
          <PrintRows rows={deductions.length ? deductions.map(([l, v]) => [l, money(v)]) : [[t("none"), "—"]]} />
          <p className="mt-1 flex justify-between font-bold"><span>{t("total")}</span><span className="tabular-nums">{money(totalDeductions)}</span></p>
        </div>
      </section>
      <section className="mt-6 flex items-center justify-between rounded-lg bg-[#0B2545] px-4 py-3 text-white">
        <span className="text-base font-bold">{t("net")}</span>
        <span className="text-xl font-bold tabular-nums">{money(slip.netAmount)}</span>
      </section>
      {slip.insuranceEmployer > 0 && <p className="mt-2 text-xs text-neutral-500">{t("employerInsuranceNote", { amount: money(slip.insuranceEmployer) })}</p>}
      <footer className="mt-10 grid grid-cols-2 gap-10 text-xs text-neutral-600">
        <p className="border-t border-neutral-400 pt-1">{t("signatureEmployee")}</p>
        <p className="border-t border-neutral-400 pt-1">{t("signatureHr")}</p>
      </footer>
    </PrintShell>
  );
}
