/** /billing/invoices/[id] — printable invoice for the company owner. */
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionAllowInactive } from "@/lib/auth/session";
import { InvoiceDocument } from "@/components/billing/InvoiceDocument";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function TenantInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionAllowInactive();
  // Same rule as the billing page: invoices are for the company owner.
  if (!session?.tenantId || session.kind !== "tenant" || session.role !== "COMPANY_OWNER") return <NoAccess />;
  const { id } = await params;
  const invoice = await db.invoice.findFirst({
    where: { id, tenantId: session.tenantId },
    include: { tenant: true, plan: true, payments: { orderBy: { createdAt: "asc" } } },
  });
  if (!invoice) notFound();
  return <InvoiceDocument invoice={invoice} backHref="/billing" />;
}
