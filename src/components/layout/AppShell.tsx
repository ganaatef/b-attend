"use client";

/**
 * AppShell — wraps authenticated pages with Sidebar + Header + MobileBottomNav.
 * Reads session from server via prop, provides logout handler.
 */
import { useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { Sidebar, type SidebarUser } from "./Sidebar";
import { Header } from "./Header";
import { PhoneTableCards } from "./PhoneTableCards";
import { MobileBottomNav } from "./MobileBottomNav";
import { SubscriptionBanner } from "@/components/banners/SubscriptionBanner";
import { DemoBanner } from "@/components/DemoBanner";
import { DemoGuard } from "./DemoGuard";
import { isDemoMode } from "@/lib/demo-mode";
import { cn } from "@/lib/utils";

// Build-time constant: production builds leave NEXT_PUBLIC_DEMO_MODE unset.
const SHOW_DEMO_BANNER = isDemoMode();

export interface AppShellSession extends SidebarUser {
  subscriptionStatus?: string;
  trialEndsAt?: string | null;
  unreadNotifications?: number;
  /** The public read-only demo. */
  demo?: boolean;
}

export function AppShell({ session, children }: { session: AppShellSession; children: React.ReactNode }) {
  const router = useRouter();

  async function handleLogout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (res.ok) router.push("/login");
  }

  return (
    // MotionConfig: every framer-motion animation in the shell (sidebar and
    // bottom-nav indicators) stands still for reduced-motion visitors.
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh bg-background">
        <div className="contents print:hidden"><Sidebar user={session} /></div>
        {/* Platform admin pages get the teal accent (.ba-admin) so they feel
            distinct from a company's own app. */}
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col bg-no-repeat print:bg-none",
            session.kind === "platform"
              ? "ba-admin bg-[radial-gradient(70%_340px_at_50%_0%,rgba(13,148,136,0.08),transparent)]"
              : "bg-[radial-gradient(70%_340px_at_50%_0%,rgba(30,136,229,0.08),transparent)]",
          )}
        >
          <div className="print:hidden">
            {session.subscriptionStatus && session.subscriptionStatus !== "ACTIVE" && (
              <SubscriptionBanner status={session.subscriptionStatus} trialEndsAt={session.trialEndsAt} />
            )}
            <Header user={session} onLogout={handleLogout} unreadNotifications={session.unreadNotifications ?? 0} />
            {session.demo ? <DemoGuard /> : null}
            {SHOW_DEMO_BANNER ? <DemoBanner /> : null}
          </div>
          <main className="min-w-0 flex-1 px-4 py-6 pb-[calc(7rem_+_env(safe-area-inset-bottom))] sm:px-6 md:pb-6 print:p-0">{children}</main>
          <PhoneTableCards />
          <div className="print:hidden"><MobileBottomNav user={session} onLogout={handleLogout} /></div>
        </div>
      </div>
    </MotionConfig>
  );
}
