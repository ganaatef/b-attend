"use server";

/** Platform billing team: confirm (renews the subscription) or reject a transfer receipt. */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { logPlatformEvent } from "@/lib/auth/audit";
import { rejectTransferReceipt } from "@/lib/billing/transfer-receipts";
import { markInvoicePaidAndActivate } from "@/app/admin/launch-billing-actions";

async function requireBillingAdmin() {
  const session = await getSession();
  if (!session || session.kind !== "platform" || !new Set(["SUPER_ADMIN", "BILLING_ADMIN"]).has(session.role)) throw new Error("FORBIDDEN");
  return session;
}

export async function confirmReceiptAction(paymentId: string): Promise<{ ok: boolean; error?: string }> {
  await requireBillingAdmin();
  const payment = await db.payment.findUnique({ where: { id: paymentId }, select: { status: true, invoiceId: true, attachmentId: true } });
  if (!payment?.invoiceId || payment.status !== "PENDING" || !payment.attachmentId) return { ok: false, error: "This receipt is no longer waiting for review." };
  const invoice = await db.invoice.findUnique({ where: { id: payment.invoiceId }, select: { status: true } });
  if (!invoice || invoice.status === "PAID" || invoice.status === "VOID" || invoice.status === "REFUNDED") {
    return { ok: false, error: "The invoice is already paid or void. Reject this receipt with a note instead." };
  }
  try {
    const result = await markInvoicePaidAndActivate(payment.invoiceId, "BANK_TRANSFER", paymentId);
    revalidatePath("/admin/payments");
    return result && typeof result === "object" && "ok" in result ? (result as { ok: boolean; error?: string }) : { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message === "RECEIPT_NOT_PENDING") return { ok: false, error: "This receipt is no longer waiting for review." };
    throw error;
  }
}

export async function rejectReceiptAction(paymentId: string, note: string): Promise<{ ok: boolean; error?: string }> {
  const session = await requireBillingAdmin();
  if (!note.trim()) return { ok: false, error: "Write the reason so the customer knows what to fix." };
  const payment = await db.payment.findUnique({ where: { id: paymentId }, select: { tenantId: true, invoiceId: true } });
  if (!payment || !(await rejectTransferReceipt(paymentId, note))) return { ok: false, error: "This receipt is no longer waiting for review." };
  await logPlatformEvent({ actorId: session.sub, actorEmail: session.email, action: "PAYMENT_RECEIPT_REJECTED", entityType: "Payment", entityId: paymentId, reason: note.trim().slice(0, 500), afterData: { tenantId: payment.tenantId, invoiceId: payment.invoiceId } });
  revalidatePath("/admin/payments");
  return { ok: true };
}
