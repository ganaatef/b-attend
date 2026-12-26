import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AdminPwaInstall } from "@/components/admin/AdminPwaInstall";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "TeamLano Admin",
  manifest: "/admin-pwa/manifest.webmanifest",
  applicationName: "TeamLano Admin",
  icons: { icon: "/admin-pwa/icon-192.png", apple: "/admin-pwa/icon-180.png" },
  appleWebApp: { capable: true, title: "TeamLano Admin", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0B2545" };

export default async function InstallAdminPage() {
  const t = await getTranslations("adminPwa");
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 px-4 py-8">
      <div className="flex items-center gap-4">
        {/* Distinct platform admin icon, not the staff app icon. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/admin-pwa/icon-192.png" width="76" height="76" alt="" className="rounded-2xl" />
        <div><h1 className="text-xl font-bold">{t("title")}</h1><p className="text-sm text-muted-foreground">{t("online")}</p></div>
      </div>
      <AdminPwaInstall />
      <Button asChild className="w-full"><Link href="/admin">{t("openAdmin")}</Link></Button>
    </main>
  );
}
