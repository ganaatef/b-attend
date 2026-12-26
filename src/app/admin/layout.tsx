/**
 * /admin/layout — wraps all admin pages with AppShell + impersonation banner.
 */
import { redirect } from "next/navigation";
import type { Metadata, Viewport } from "next";
import { AdminPwaInstall } from "@/components/admin/AdminPwaInstall";
import { getSession } from "@/lib/auth/session";
import { AppShell, type AppShellSession } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  manifest: "/admin-pwa/manifest.webmanifest",
  applicationName: "TeamLano Admin",
  icons: {
    icon: "/admin-pwa/icon-192.png",
    apple: "/admin-pwa/icon-180.png",
  },
  appleWebApp: { capable: true, title: "TeamLano Admin", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0B2545" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session || session.kind !== "platform") {
    redirect("/login?next=/admin");
  }

  const appShellSession: AppShellSession = {
    name: session.name,
    email: session.email,
    role: session.role,
    kind: "platform",
  };

  return <AppShell session={appShellSession}><AdminPwaInstall />{children}</AppShell>;
}
