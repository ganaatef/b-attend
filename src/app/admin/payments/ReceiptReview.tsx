"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmReceiptAction, rejectReceiptAction } from "./receipt-actions";

export function ReceiptReview({ paymentId }: { paymentId: string }) {
  const t = useTranslations("adminPayments");
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    const result = await fn();
    if (!result.ok) setError(result.error ?? t("reviewFailed"));
    else router.refresh();
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={pending} onClick={() => { if (confirm(t("confirmPrompt"))) run(() => confirmReceiptAction(paymentId)); }}>{t("confirmReceipt")}</Button>
      <Input className="h-8 w-48" placeholder={t("rejectNote")} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      <Button size="sm" variant="outline" disabled={pending || !note.trim()} onClick={() => run(() => rejectReceiptAction(paymentId, note))}>{t("rejectReceipt")}</Button>
      {error && <p role="alert" className="w-full text-xs text-destructive">{error}</p>}
    </div>
  );
}
