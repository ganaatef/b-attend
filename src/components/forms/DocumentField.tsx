"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FileText, Paperclip } from "lucide-react";
import { Label } from "@/components/ui/label";

const MAX_BYTES = 4 * 1024 * 1024;

/**
 * File input for a supporting document (photo or PDF), e.g. a medical
 * certificate. Sent with the form under the name "document".
 */
export function DocumentField({ required, hint, id = "document" }: { required: boolean; hint?: string; id?: string }) {
  const t = useTranslations("documents");
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Label htmlFor={id} className="flex items-center gap-1.5">
        <Paperclip className="h-3.5 w-3.5" />
        {required ? t("requiredLabel") : t("optionalLabel")}
      </Label>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <label
        htmlFor={id}
        className={`mt-1.5 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm ${required && !name ? "border-amber-400 bg-amber-50/60" : "border-border bg-muted/30"}`}
      >
        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{name ?? t("choose")}</span>
      </label>
      <input
        id={id}
        name="document"
        type="file"
        accept="image/*,application/pdf"
        required={required}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file && file.size > MAX_BYTES) {
            setError(t("tooLarge"));
            event.target.value = "";
            setName(null);
            return;
          }
          setError(null);
          setName(file?.name ?? null);
        }}
      />
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
