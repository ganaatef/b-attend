"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DocumentField } from "@/components/forms/DocumentField";
import { ServerError } from "@/components/forms/ServerError";
import { uploadMyDocumentAction, type MyDocumentState } from "./actions";

/** Upload a new document, or (with documentId) the scan for an existing one. */
export function UploadForm({ types, documentId, compact }: { types: { value: string; label: string }[]; documentId?: string; compact?: boolean }) {
  const t = useTranslations("myDocuments");
  const [state, action, pending] = useActionState<MyDocumentState, FormData>(uploadMyDocumentAction, { ok: false, error: "" });
  return (
    <form action={action} className="space-y-3">
      {documentId ? (
        <input type="hidden" name="documentId" value={documentId} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="documentType">{t("typeLabel")}</Label>
            <select id="documentType" name="documentType" required className="flex h-9 w-full rounded-lg border border-input bg-card px-3 text-sm">
              {types.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="documentNumber">{t("numberLabel")}</Label>
            <Input id="documentNumber" name="documentNumber" maxLength={60} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expiryDate">{t("expiryLabel")}</Label>
            <Input id="expiryDate" name="expiryDate" type="date" />
          </div>
        </div>
      )}
      <DocumentField required id={documentId ? `document-${documentId}` : "document"} />
      {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
      {state.ok && <p className="text-xs text-brand-success">{t("uploaded")}</p>}
      <Button type="submit" size="sm" disabled={pending}>{compact ? t("uploadForThis") : t("submit")}</Button>
    </form>
  );
}
