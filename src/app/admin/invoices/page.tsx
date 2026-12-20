/** /admin/invoices */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { InvoiceBadge } from "@/components/badges/StatusBadges";
import { InvoiceActions } from "./InvoiceActions";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { CreditCard } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { formatInvoiceDate } from "@/lib/billing/invoice-view";
import { OUTSTANDING_INVOICE_STATUSES, effectiveInvoiceStatus, invoiceStatusFilterWhere } from "@/lib/billing/invoice-status";
import { adminPageMetadata } from "@/lib/admin-metadata";

export async function generateMetadata() {
  return adminPageMetadata("adminInvoices");
}

export const dynamic = "force-dynamic";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const t = await getTranslations("adminInvoices");
  const locale = await getLocale();
  const money = (amount: number, currency?: string) => formatMoney(amount, currency, locale);
  const params = await searchParams;
  const now = new Date();
  // Filter on the status the admin sees: unpaid invoices past their due day count as OVERDUE.
  const where = invoiceStatusFilterWhere(params.status, now) ?? {};
  const rows = await db.invoice.findMany({
    where,
    include: { tenant: true, plan: true },
    orderBy: { createdAt: "desc" },
  });
  const invoices = rows.map((inv) => ({ ...inv, displayStatus: effectiveInvoiceStatus(inv, now) }));

  const statusFilters = ["ALL", "DRAFT", "ISSUED", "PENDING_PAYMENT", "PAID", "OVERDUE", "VOID", "REFUNDED"] as const;
  const statusLabels: Record<string, string> = {
    ALL: t("all"),
    DRAFT: t("draft"),
    ISSUED: t("issued"),
    PENDING_PAYMENT: t("pendingPayment"),
    PAID: t("paid"),
    OVERDUE: t("overdue"),
    VOID: t("void"),
    REFUNDED: t("refunded"),
  };
  const outstanding = new Set<string>(OUTSTANDING_INVOICE_STATUSES);
  const totalPaid = invoices.filter((i) => i.displayStatus === "PAID").reduce((s, i) => s + i.total, 0);
  const totalOutstanding = invoices.filter((i) => outstanding.has(i.displayStatus)).reduce((s, i) => s + i.total, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("invoiceCount", { count: invoices.length, paid: money(totalPaid), outstanding: money(totalOutstanding) })}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {statusFilters.map((s) => {
          const active = (params.status ?? "ALL") === s || (s === "ALL" && !params.status);
          return (
            <Link key={s} href={s === "ALL" ? "/admin/invoices" : `/admin/invoices?status=${s}`} className={`rounded-md px-3 py-1.5 text-xs font-medium ${active ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground hover:bg-muted"}`}>
              {statusLabels[s]}
            </Link>
          );
        })}
      </div>
      <Card className="border-border">
        {invoices.length === 0 ? <EmptyState title={t("noInvoices")} icon={CreditCard} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("invoice")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("tenant")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("total")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("dueDate")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("actions")}</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link href={`/admin/invoices/${inv.id}`} className="font-medium text-foreground hover:text-brand-accent hover:underline" dir="ltr">{inv.number}</Link>
                      <p className="text-xs text-muted-foreground">{inv.plan?.name ?? "—"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/admin/tenants/${inv.tenantId}`} className="text-foreground hover:text-brand-accent">{inv.tenant.name}</Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{money(inv.total, inv.currency)}</td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground sm:table-cell">{formatInvoiceDate(inv.dueDate, locale)}</td>
                    <td className="px-4 py-3"><InvoiceBadge status={inv.displayStatus} /></td>
                    <td className="px-4 py-3">
                      {outstanding.has(inv.displayStatus) && <InvoiceActions invoiceId={inv.id} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
