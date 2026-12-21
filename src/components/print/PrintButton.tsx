"use client";

import { Printer } from "lucide-react";

/** Opens the browser's print dialog, where "Save as PDF" makes the file. */
export function PrintButton({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="print:hidden mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
      <button type="button" onClick={() => window.print()} className="ba-action">
        <Printer className="h-4 w-4" /> {label}
      </button>
      <span className="text-xs text-muted-foreground">{hint}</span>
    </div>
  );
}
