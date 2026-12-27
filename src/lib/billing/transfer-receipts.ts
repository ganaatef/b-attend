/**
 * Paying the subscription by bank transfer / InstaPay: the company owner
 * uploads the transfer receipt against an unpaid invoice; it waits as a
 * PENDING payment until the platform's billing team confirms it (which marks
 * the invoice paid and renews the subscription) or rejects it with a note.
 */
import { db } from "@/lib/db";
import { notifyPlatformAfterCommit } from "@/lib/notifications/platform-push";
import { ATTACHMENT_PURPOSE, prepareUpload, storeAttachment, type UploadError } from "@/lib/files/attachments";

export const PAYABLE_INVOICE_STATUSES = ["ISSUED", "PENDING_PAYMENT", "OVERDUE"] as const;

export type SubmitReceiptResult =
  | { ok: true; paymentId: string }
  | { ok: false; error: "INVOICE_NOT_PAYABLE" | "ALREADY_SUBMITTED" | "REFERENCE_REQUIRED" | UploadError };

export async function submitTransferReceipt(input: {
  tenantId: string;
  userId: string;
  userEmail: string;
  invoiceId: string;
  reference: string;
  note?: string | null;
  file: unknown;
}): Promise<SubmitReceiptResult> {
  const reference = input.reference.trim().slice(0, 120);
  if (!reference) return { ok: false, error: "REFERENCE_REQUIRED" };
  const invoice = await db.invoice.findFirst({
    where: { id: input.invoiceId, tenantId: input.tenantId },
    select: { id: true, status: true, total: true, currency: true, number: true },
  });
  if (!invoice || !(PAYABLE_INVOICE_STATUSES as readonly string[]).includes(invoice.status)) {
    return { ok: false, error: "INVOICE_NOT_PAYABLE" };
  }
  const waiting = await db.payment.findFirst({ where: { invoiceId: invoice.id, status: "PENDING", attachmentId: { not: null } }, select: { id: true } });
  if (waiting) return { ok: false, error: "ALREADY_SUBMITTED" };
  const upload = await prepareUpload(input.file);
  if (!upload.ok) return { ok: false, error: upload.code };

  const payment = await db.$transaction(async (tx) => {
    const attachment = await storeAttachment(tx, {
      companyId: input.tenantId,
      employeeId: null,
      uploadedById: input.userId,
      purpose: ATTACHMENT_PURPOSE.PAYMENT_RECEIPT,
      file: upload.file,
    });
    const created = await tx.payment.create({
      data: {
        tenantId: input.tenantId,
        invoiceId: invoice.id,
        amount: invoice.total,
        currency: invoice.currency,
        provider: "BANK_TRANSFER",
        reference,
        status: "PENDING",
        attachmentId: attachment.id,
        submittedByUserId: input.userId,
        customerNote: input.note?.trim().slice(0, 500) || null,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        companyId: input.tenantId,
        actorId: input.userId,
        actorEmail: input.userEmail,
        action: "PAYMENT_RECEIPT_SUBMITTED",
        entityType: "Invoice",
        entityId: invoice.id,
        reason: `Transfer receipt for invoice ${invoice.number}`,
        afterData: JSON.stringify({ paymentId: created.id, amount: invoice.total, reference }),
      },
    });
    return created;
  });
  notifyPlatformAfterCommit("PAYMENT");
  return { ok: true, paymentId: payment.id };
}

/** Rejecting a receipt (wrong amount, unreadable…): the invoice stays unpaid and the owner can upload again. */
export async function rejectTransferReceipt(paymentId: string, note: string) {
  const updated = await db.payment.updateMany({
    where: { id: paymentId, status: "PENDING", attachmentId: { not: null } },
    data: { status: "FAILED", reviewNote: note.trim().slice(0, 500) || null },
  });
  return updated.count === 1;
}
