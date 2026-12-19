"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog (print or save as PDF). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" size="sm" onClick={() => window.print()} className="print:hidden">
      <Printer className="me-1.5 h-4 w-4" /> {label}
    </Button>
  );
}
