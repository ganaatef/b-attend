"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { localeNames, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** Names the language it switches to. tone="dark" is for dark bars such as the public header. */
export function LanguageSwitcher({ tone = "default" }: { tone?: "default" | "dark" } = {}) {
  const router = useRouter();
  const next: Locale = (useLocale() as Locale) === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      lang={next}
      onClick={() => {
        document.cookie = `NEXT_LOCALE=${next};path=/;max-age=31536000`;
        router.refresh();
      }}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
        tone === "dark" ? "border-white/15 bg-white/5 text-white hover:bg-white/10" : "border-border bg-card text-foreground shadow-xs hover:bg-muted",
      )}
    >
      <Globe className="h-3.5 w-3.5" />
      {localeNames[next]}
    </button>
  );
}
