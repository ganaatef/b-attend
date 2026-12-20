"use client";

import { useState, useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { isDemoMode } from "@/lib/demo-mode";

const STORAGE_KEY = "demo-banner-dismissed";

/** Rendered only by demo deployments (NEXT_PUBLIC_DEMO_MODE="true"). */
export function DemoBanner() {
  const t = useTranslations("common");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isDemoMode()) return;
    if (localStorage.getItem(STORAGE_KEY) === "1") return;
    // One-time post-hydration init from localStorage — safe, no cascade
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisible(true);
  }, []);

  function dismiss() {
    localStorage.setItem(STORAGE_KEY, "1");
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="flex items-center gap-3 border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-sm text-amber-800">
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="flex-1 font-medium">
        {t("demoBanner")}
      </span>
      <button
        type="button"
        onClick={dismiss}
        className="ms-2 shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-200 hover:text-amber-900"
        aria-label={t("dismissDemoBanner")}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
