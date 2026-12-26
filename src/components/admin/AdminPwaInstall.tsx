"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function AdminPwaInstall() {
  const t = useTranslations("adminPwa");
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [instructions, setInstructions] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) return;
    setVisible(true);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallEvent);
    };
    const onInstalled = () => {
      setVisible(false);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      // No offline or background caching for financially sensitive admin data.
      void navigator.serviceWorker.register("/admin-pwa/sw.js", { scope: "/admin" }).catch(() => {});
    }
  }, []);

  if (!visible) return null;
  async function install() {
    if (!prompt) {
      setInstructions(v => !v);
      return;
    }
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") setVisible(false);
    } catch {
      setInstructions(true);
    } finally {
      setPrompt(null);
    }
  }

  return (
    <section className="mb-4 rounded-lg border border-border bg-card p-3 text-sm" aria-label={t("title")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t("title")}</p>
          <p className="text-xs text-muted-foreground">{t("description")}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={install} aria-expanded={instructions}>
          <Download className="size-4" /> {t("install")}
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={() => setVisible(false)} aria-label={t("dismiss")}>
          <X className="size-4" />
        </Button>
      </div>
      {instructions && <div className="mt-2 space-y-1 rounded-md bg-muted p-3 text-xs">
        <p>{t("android")}</p>
        <p>{t("ios")}</p>
        <p>{t("online")}</p>
      </div>}
    </section>
  );
}
