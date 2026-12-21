"use client";

/**
 * Authenticated top header — desktop.
 */
import Link from "next/link";
import { LogOut, Bell, User as UserIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { SidebarUser } from "./Sidebar";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Logo } from "./Logo";

const phaseLabels: Record<string, string> = {
  "/admin": "superAdminCenter",
  "/dashboard": "companyDashboard",
  "/today": "myDay",
  "/live": "liveAttendance",
};

export function Header({ user, onLogout, unreadNotifications = 0 }: { user: SidebarUser; onLogout: () => void; unreadNotifications?: number }) {
  const pathname = usePathname();
  const t = useTranslations("header");
  const tNav = useTranslations("nav");
  const phaseKey = phaseLabels[pathname];
  const title = phaseKey ? t(phaseKey as any) : "B-Attend";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/60 bg-background/80 px-4 backdrop-blur-xl supports-[backdrop-filter]:bg-background/65 sm:gap-4 sm:px-6">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#1e88e5]/35 to-transparent"
      />
      <Logo className="h-7 w-7 shrink-0 rounded-lg md:hidden" />
      <p className="min-w-0 truncate text-base font-bold text-foreground">{title}</p>
      <div className="ms-auto flex items-center gap-2">
        <div className="hidden md:block"><LanguageSwitcher /></div>
        <Link
          href="/notifications"
          aria-label={unreadNotifications > 0 ? `${t("notifications")} (${unreadNotifications})` : t("notifications")}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Bell className="h-5 w-5" />
          {unreadNotifications > 0 ? (
            <span className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold leading-none text-white ring-2 ring-background">
              {unreadNotifications > 99 ? "99+" : unreadNotifications}
            </span>
          ) : null}
        </Link>
        <div className="hidden items-center gap-2 rounded-full border border-border/80 bg-card py-1 pe-3 ps-1 text-xs shadow-[var(--shadow-card)] sm:flex">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#1e88e5] to-[#0b2545] text-[11px] font-bold text-white">
            {user.name.charAt(0).toUpperCase() || <UserIcon className="h-3.5 w-3.5" />}
          </span>
          <span className="max-w-[10rem] truncate font-semibold text-foreground">{user.name}</span>
          <span className="hidden text-muted-foreground lg:inline">·</span>
          <span className="hidden max-w-[14rem] truncate text-muted-foreground lg:inline">{user.email}</span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs font-medium md:inline-flex text-foreground shadow-xs transition-colors hover:border-destructive/30 hover:bg-destructive/5 hover:text-destructive"
        >
          <LogOut className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("logout")}
        </button>
      </div>
    </header>
  );
}
