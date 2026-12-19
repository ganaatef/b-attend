/** /admin/invoices/[id] — printable invoice for platform staff. */
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { InvoiceDocument } from "@/components/billing/InvoiceDocument";
import { adminPageMetadata } from "@/lib/admin-metadata";

export async function generateMetadata() {
  return adminPageMetadata("adminInvoices");
}

export const dynamic = "force-dynamic";

export default async function AdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = await db.invoice.findUnique({
    where: { id },
    include: { tenant: true, plan: true, payments: { orderBy: { createdAt: "asc" } } },
  });
  if (!invoice) notFound();
  return <InvoiceDocument invoice={invoice} backHref="/admin/invoices" />;
}
