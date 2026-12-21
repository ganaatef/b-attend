"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DocumentField } from "@/components/forms/DocumentField";
import { ServerError } from "@/components/forms/ServerError";
import { uploadDocumentFileAction } from "../../actions";

/** Attach or replace the scan of an employee document. */
export function UploadFileForm({ documentId, hasFile }: { documentId: string; hasFile: boolean }) {
  const t = useTranslations("documents");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = await uploadDocumentFileAction(documentId, new FormData(event.currentTarget));
        setPending(false);
        if (!result.ok) setError(result.error ?? null);
        else {
          (event.target as HTMLFormElement).reset();
          router.refresh();
        }
      }}
    >
      <DocumentField required />
      {error && <p className="text-xs text-destructive"><ServerError message={error} /></p>}
      <Button type="submit" size="sm" disabled={pending}>{hasFile ? t("replaceFile") : t("uploadFile")}</Button>
    </form>
  );
}
