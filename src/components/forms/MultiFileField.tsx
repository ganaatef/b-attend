"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Images, Paperclip } from "lucide-react";
import { Label } from "@/components/ui/label";

const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Several photos or PDFs in one field, sent as "documents". The total request
 * stays under the server limit only for a few phone photos, so the count is capped.
 */
export function MultiFileField({ id, label, hint, max = 5 }: { id: string; label: string; hint?: string; max?: number }) {
  const t = useTranslations("tasks");
  const [names, setNames] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Label htmlFor={id} className="flex items-center gap-1.5"><Paperclip className="h-3.5 w-3.5" />{label}</Label>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <label htmlFor={id} className="mt-1.5 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 text-sm">
        <Images className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{names.length ? names.join("، ") : t("chooseFiles", { max })}</span>
      </label>
      <input
        id={id}
        name="documents"
        type="file"
        multiple
        accept="image/*,application/pdf"
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > max) {
            setError(t("tooManyFiles", { max }));
            event.target.value = "";
            setNames([]);
            return;
          }
          if (files.some((file) => file.size > MAX_BYTES)) {
            setError(t("error_FILE_TOO_LARGE"));
            event.target.value = "";
            setNames([]);
            return;
          }
          setError(null);
          setNames(files.map((file) => file.name));
        }}
      />
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
