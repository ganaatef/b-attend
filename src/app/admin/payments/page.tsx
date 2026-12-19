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
import { displayPaymentProvider } from "@/lib/locale-display";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { requirePlatformPage } from "@/lib/auth/platform-page-guard";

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
      <div>
        <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("summary", { count: payments.length, total: money(total) })}</p>
      </div>
      <Card className="border-border">
        {payments.length === 0 ? <EmptyState title={t("noPayments")} icon={Wallet} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-xs text-muted-foreground">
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
                  <tr key={p.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link href={`/admin/tenants/${p.tenantId}`} className="font-medium text-foreground hover:text-brand-accent">{p.tenant.name}</Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{p.invoice?.number ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{money(p.amount, p.currency)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{displayPaymentProvider(p.provider, locale)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{p.reference ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{p.paidAt ? new Date(p.paidAt).toLocaleDateString() : "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant={p.status === "CONFIRMED" ? "default" : p.status === "PENDING" ? "secondary" : "destructive"} className={p.status === "CONFIRMED" ? "bg-brand-success text-white border-transparent" : ""}>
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
