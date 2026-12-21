/** /admin/payments */
import Link from "next/link";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { formatMoney } from "@/lib/money";
import { getStatusLabel } from "@/lib/status-labels";
import { displayPaymentProvider, dateLocale } from "@/lib/locale-display";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { requirePlatformPage } from "@/lib/auth/platform-page-guard";
import { PageHeader } from "@/components/app/PageHeader";
import { Wallet as PageIcon } from "lucide-react";

export async function generateMetadata() {
  return adminPageMetadata("adminPayments");
}

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  await requirePlatformPage("payments");
  const locale = await getLocale();
  const t = await getTranslations("adminPayments");
  const money = (amount: number, currency?: string) => formatMoney(amount, currency, locale);
  const payments = await db.payment.findMany({ include: { tenant: true, invoice: true }, orderBy: { createdAt: "desc" } });
  const total = payments.filter((p) => p.status === "CONFIRMED").reduce((s, p) => s + p.amount, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("summary", { count: payments.length, total: money(total) })}
        icon={PageIcon}
      />
      <Card className="border-border">
        {payments.length === 0 ? <EmptyState title={t("noPayments")} icon={Wallet} /> : (
          <div className="ba-table-wrap">
            <table className="ba-table">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("tenant")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("invoice")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("amount")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("provider")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("reference")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("paidAt")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/tenants/${p.tenantId}`} className="font-medium text-foreground hover:text-brand-accent">{p.tenant.name}</Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{p.invoice?.number ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{money(p.amount, p.currency)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{displayPaymentProvider(p.provider, locale)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{p.reference ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{p.paidAt ? new Date(p.paidAt).toLocaleDateString(dateLocale(locale)) : "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant={p.status === "CONFIRMED" ? "default" : p.status === "PENDING" ? "secondary" : "destructive"} className={p.status === "CONFIRMED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : ""}>
                        {getStatusLabel(p.status, locale)}
                      </Badge>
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
