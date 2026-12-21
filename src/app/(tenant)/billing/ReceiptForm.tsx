"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Upload } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { DocumentField } from "@/components/forms/DocumentField";
import { submitReceiptAction, type ReceiptState } from "./receipt-actions";

/** "I paid by transfer": reference + receipt for one unpaid invoice. */
export function ReceiptForm({ invoiceId, invoiceNumber, amount }: { invoiceId: string; invoiceNumber: string; amount: string }) {
  const t = useTranslations("billing");
  const [state, action, pending] = useActionState<ReceiptState, FormData>(submitReceiptAction, null);
  if (state?.ok) return <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{t("receiptSent")}</p>;
  const errorKey = state?.code ? `receiptError_${state.code}` : null;
  return (
    <form action={action} className="space-y-3 rounded-lg border border-border p-3">
      <p className="text-sm font-semibold text-foreground">{t("receiptFor", { number: invoiceNumber, amount })}</p>
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <div>
        <Label htmlFor={`ref-${invoiceId}`}>{t("receiptReference")}</Label>
        <Input id={`ref-${invoiceId}`} name="reference" required maxLength={120} dir="ltr" placeholder={t("receiptReferenceHint")} />
      </div>
      <DocumentField required id={`receipt-${invoiceId}`} hint={t("receiptFileHint")} />
      <div>
        <Label htmlFor={`note-${invoiceId}`}>{t("receiptNote")}</Label>
        <Input id={`note-${invoiceId}`} name="note" maxLength={500} />
      </div>
      {errorKey && <p role="alert" className="text-sm text-destructive">{t.has(errorKey as never) ? t(errorKey as never) : t("receiptError_FAILED")}</p>}
      <Button type="submit" disabled={pending}><Upload className="me-1.5 h-4 w-4" />{pending ? t("receiptSending") : t("receiptSubmit")}</Button>
    </form>
  );
}
