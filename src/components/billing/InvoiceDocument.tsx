/**
 * Printable invoice, shared by the customer billing page and the admin
 * invoice list. Printing uses the browser's own dialog (print or save as PDF).
 */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { Invoice, Payment, Plan, Tenant } from "@prisma/client";
import { InvoiceBadge } from "@/components/badges/StatusBadges";
import { formatMoney } from "@/lib/money";
import { effectiveInvoiceStatus } from "@/lib/billing/invoice-status";
import { formatInvoiceDate, invoiceLineDescription } from "@/lib/billing/invoice-view";
import { getStatusLabel } from "@/lib/status-labels";
import { displayPaymentProvider } from "@/lib/locale-display";
import { PrintButton } from "./PrintButton";

export type InvoiceForDocument = Invoice & { tenant: Tenant; plan: Plan | null; payments: Payment[] };

export async function InvoiceDocument({ invoice, backHref }: { invoice: InvoiceForDocument; backHref: string }) {
  const t = await getTranslations("invoiceView");
  const locale = await getLocale();
  const isArabic = locale === "ar";
  const money = (amount: number) => formatMoney(amount, invoice.currency, locale);
  const date = (value: Date | null) => formatInvoiceDate(value, locale);
  const status = effectiveInvoiceStatus(invoice, new Date());
  const companyName = (isArabic ? invoice.tenant.nameAr || invoice.tenant.name : invoice.tenant.name);
  const planName = invoice.plan ? (isArabic ? invoice.plan.nameAr || invoice.plan.name : invoice.plan.name) : null;
  const description = invoiceLineDescription(
    { seats: invoice.seats, seatAction: invoice.seatAction, planName },
    {
      seats: (count) => t("lineSeats", { count }),
      seatIncrease: (count) => t("lineSeatIncrease", { count }),
      plan: (name) => t("linePlan", { name }),
      fallback: t("lineSubscription"),
    },
  );
  const period = invoice.billingPeriodStart || invoice.billingPeriodEnd
    ? `${date(invoice.billingPeriodStart)} – ${date(invoice.billingPeriodEnd)}`
    : null;
  const confirmedPayments = invoice.payments.filter((payment) => payment.status === "CONFIRMED");

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link href={backHref} className="text-xs text-muted-foreground hover:text-foreground">
          <span className="rtl:hidden">←</span><span className="ltr:hidden">→</span> {t("back")}
        </Link>
        <PrintButton label={t("print")} />
      </div>

      <article className="rounded-xl border border-border bg-card p-6 text-sm shadow-sm sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-xl font-bold text-foreground">TeamLano</p>
            <p className="text-xs text-muted-foreground">{t("issuer")}</p>
          </div>
          <div className="text-end">
            <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
            <p className="font-mono text-sm text-foreground" dir="ltr">{invoice.number}</p>
            <div className="mt-1"><InvoiceBadge status={status} /></div>
          </div>
        </header>

        <section className="grid gap-4 border-b border-border py-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("billTo")}</p>
            <p className="mt-1 font-semibold text-foreground">{companyName}</p>
            <p className="text-muted-foreground">{invoice.tenant.ownerName}</p>
            <p className="text-muted-foreground" dir="ltr">{invoice.tenant.ownerEmail}</p>
            {invoice.tenant.city ? <p className="text-muted-foreground">{invoice.tenant.city}</p> : null}
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">{t("issueDate")}</dt><dd className="text-foreground">{date(invoice.createdAt)}</dd>
            <dt className="text-muted-foreground">{t("dueDate")}</dt><dd className="text-foreground">{date(invoice.dueDate)}</dd>
            {period ? (<><dt className="text-muted-foreground">{t("period")}</dt><dd className="text-foreground">{period}</dd></>) : null}
            {invoice.paidAt ? (<><dt className="text-muted-foreground">{t("paidOn")}</dt><dd className="text-foreground">{date(invoice.paidAt)}</dd></>) : null}
          </dl>
        </section>

        <section className="py-5">
          <table className="w-full">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="py-2 text-start font-medium">{t("description")}</th>
                <th className="py-2 text-end font-medium">{t("amount")}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border/60">
                <td className="py-3 text-foreground">{description}{period ? <span className="block text-xs text-muted-foreground">{period}</span> : null}</td>
                <td className="py-3 text-end text-foreground">{money(invoice.subtotal)}</td>
              </tr>
            </tbody>
          </table>
          <dl className="ms-auto mt-4 grid max-w-xs grid-cols-2 gap-y-1">
            <dt className="text-muted-foreground">{t("subtotal")}</dt><dd className="text-end text-foreground">{money(invoice.subtotal)}</dd>
            {invoice.discount ? (<><dt className="text-muted-foreground">{t("discount")}</dt><dd className="text-end text-foreground">− {money(invoice.discount)}</dd></>) : null}
            {invoice.tax ? (<><dt className="text-muted-foreground">{t("tax")}</dt><dd className="text-end text-foreground">{money(invoice.tax)}</dd></>) : null}
            <dt className="border-t border-border pt-2 font-semibold text-foreground">{t("total")}</dt>
            <dd className="border-t border-border pt-2 text-end text-base font-bold text-foreground">{money(invoice.total)}</dd>
          </dl>
        </section>

        {confirmedPayments.length > 0 ? (
          <section className="border-t border-border py-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("payments")}</p>
            <ul className="mt-2 space-y-1">
              {confirmedPayments.map((payment) => (
                <li key={payment.id} className="flex flex-wrap justify-between gap-2">
                  <span className="text-foreground">{displayPaymentProvider(payment.provider, locale)}{payment.reference ? <span className="text-muted-foreground" dir="ltr"> · {payment.reference}</span> : null}</span>
                  <span className="text-muted-foreground">{date(payment.paidAt ?? payment.createdAt)} · {money(payment.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {invoice.notes ? (
          <section className="border-t border-border py-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("notes")}</p>
            <p className="mt-1 whitespace-pre-wrap text-foreground">{invoice.notes}</p>
          </section>
        ) : null}

        <footer className="border-t border-border pt-4 text-xs text-muted-foreground">
          {t("footer", { status: getStatusLabel(status, locale) })}
        </footer>
      </article>
    </div>
  );
}
