"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { localeNames, type Locale, locales } from "@/i18n/config";

/** tone="dark" is for dark bars such as the public header. */
export function LanguageSwitcher({ tone = "default" }: { tone?: "default" | "dark" } = {}) {
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent | TouchEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Switch language"
        className={
          tone === "dark"
            ? "inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/10"
            : "inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-muted"
        }
      >
        <Globe className="h-3.5 w-3.5" />
        <span>{localeNames[locale]}</span>
      </button>
      {open ? (
        <div
          role="listbox"
          className="ba-fade-down absolute end-0 top-full z-50 mt-1.5 min-w-[130px] overflow-hidden rounded-lg border border-border bg-card text-foreground shadow-[var(--shadow-lift)]"
        >
          {locales.map((l) => (
            <button
              key={l}
              type="button"
              role="option"
              aria-selected={l === locale}
              onClick={() => {
                setOpen(false);
                document.cookie = `NEXT_LOCALE=${l};path=/;max-age=31536000`;
                router.refresh();
              }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-start text-xs font-medium transition-colors hover:bg-muted ${
                l === locale ? "text-primary bg-muted/50" : "text-foreground"
              }`}
            >
              {l === locale && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
              {localeNames[l]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
