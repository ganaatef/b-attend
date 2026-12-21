"use server";

/** Company owner uploads a bank-transfer / InstaPay receipt for an unpaid invoice. */
import { revalidatePath } from "next/cache";
import { getSessionAllowInactive } from "@/lib/auth/session";
import { submitTransferReceipt } from "@/lib/billing/transfer-receipts";

export type ReceiptState = { ok: boolean; code?: string } | null;

export async function submitReceiptAction(_prev: ReceiptState, formData: FormData): Promise<ReceiptState> {
  const session = await getSessionAllowInactive();
  if (!session?.tenantId || session.kind !== "tenant" || session.role !== "COMPANY_OWNER") return { ok: false, code: "FORBIDDEN" };
  const result = await submitTransferReceipt({
    tenantId: session.tenantId,
    userId: session.sub,
    userEmail: session.email,
    invoiceId: String(formData.get("invoiceId") ?? ""),
    reference: String(formData.get("reference") ?? ""),
    note: formData.get("note") ? String(formData.get("note")) : null,
    file: formData.get("document"),
  });
  if (!result.ok) return { ok: false, code: result.error };
  revalidatePath("/billing");
  return { ok: true };
}
