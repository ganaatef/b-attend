"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { DEMO_READ_ONLY_HEADER } from "@/lib/auth/demo";

/**
 * The public demo is read only (the proxy and the session enforce it). This
 * says so: a bar on top, and a message instead of a failed save.
 */
export function DemoGuard() {
  const t = useTranslations("demoMode");

  const [refused, setRefused] = useState(false);

  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const response = await original(input, init);
      if (response.status === 403 && response.headers.get(DEMO_READ_ONLY_HEADER)) {
        setRefused(true);
        // The page waits for an answer it will not get: put it back as it was.
        setTimeout(() => window.location.reload(), 1800);
        return new Promise<Response>(() => {});
      }
      return response;
    };
    return () => {
      window.fetch = original;
    };
  }, []);

  return (
    <div role="note" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-foreground px-4 py-2 text-sm text-background print:hidden">
      <span>{t("banner")}</span>
      <Link href="/signup" className="font-semibold underline">{t("cta")}</Link>
      {refused ? <p role="alert" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-lg bg-foreground px-4 py-3 text-center font-semibold text-background shadow-lg md:bottom-8">{t("readOnly")}</p> : null}
    </div>
  );
}
