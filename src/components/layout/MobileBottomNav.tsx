"use client";

/**
 * Phone navigation (screens < md): four role-aware tabs plus "More", which
 * opens every page the user may open, grouped like the desktop sidebar,
 * with the language switch and logout.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Menu, LogOut, X } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { LanguageSwitcher } from "./LanguageSwitcher";
import {
  NAV_GROUP_ORDER,
  activeHref,
  isManagementUser,
  navItemsFor,
  roleLabel,
  type NavItem,
  type NavUser,
} from "./nav-items";

type TabKey =
  | "home"
  | "today"
  | "live"
  | "approvals"
  | "employees"
  | "clock"
  | "myRequests"
  | "mySchedule"
  | "tenants"
  | "support"
  | "invoices"
  | "schedules"
  | "profile";

const TABS: Record<"management" | "employee" | "platform", { href: string; key: TabKey }[]> = {
  management: [
    { href: "/dashboard", key: "home" },
    { href: "/live", key: "live" },
    { href: "/approvals", key: "approvals" },
    { href: "/employees", key: "employees" },
    { href: "/schedules", key: "schedules" },
  ],
  employee: [
    { href: "/today", key: "today" },
    { href: "/clock", key: "clock" },
    { href: "/requests", key: "myRequests" },
    { href: "/my-schedule", key: "mySchedule" },
    { href: "/profile", key: "profile" },
  ],
  platform: [
    { href: "/admin", key: "home" },
    { href: "/admin/tenants", key: "tenants" },
    { href: "/admin/support", key: "support" },
    { href: "/admin/invoices", key: "invoices" },
  ],
};

export interface MobileNavUser extends NavUser {
  name: string;
  email: string;
}

export function MobileBottomNav({ user, onLogout }: { user: MobileNavUser; onLogout: () => void }) {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations("mobileNav");
  const tNav = useTranslations("nav");
  const tGroups = useTranslations("navGroups");
  const tHeader = useTranslations("header");
  const [open, setOpen] = useState(false);

  const items = navItemsFor(user);
  const allowed = new Set(items.map((item) => item.href));
  const kind = user.kind === "platform" ? "platform" : isManagementUser(user) ? "management" : "employee";
  const tabs = TABS[kind].filter((tab) => allowed.has(tab.href)).slice(0, 4);
  const current = activeHref(pathname, items);

  // Close the menu after navigating (adjusting state during render, not in an effect).
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    // On rotation/resizing to desktop the panel becomes CSS-hidden. Close it
    // explicitly too, otherwise the body remains locked with no visible way out.
    const desktop = window.matchMedia("(min-width: 768px)");
    if (desktop.matches) {
      const frame = window.requestAnimationFrame(() => setOpen(false));
      return () => window.cancelAnimationFrame(frame);
    }
    const onDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };
    desktop.addEventListener("change", onDesktop);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onDesktop);
    };
  }, [open]);

  const ungrouped = items.filter((item) => !item.group);
  const groups = NAV_GROUP_ORDER.map((key) => ({ key, items: items.filter((item) => item.group === key) })).filter(
    (group) => group.items.length > 0,
  );
  const tabIsActive = (href: string) => current === href;
  const moreActive = !tabs.some((tab) => tabIsActive(tab.href));

  function menuLink(item: NavItem) {
    const Icon = item.icon;
    const active = item.href === current;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-3 text-center text-[13px] font-semibold leading-tight transition-colors",
          active
            ? "border-[#1e88e5]/40 bg-[#1e88e5]/10 text-[#0b5cab]"
            : "border-border/70 bg-card text-foreground active:bg-muted",
        )}
        onClick={() => setOpen(false)}
      >
        <Icon className={cn("h-5 w-5", active ? "text-[#1e88e5]" : "text-brand-navy/80")} />
        <span>{tNav(item.labelKey as never)}</span>
      </Link>
    );
  }

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={t("menuTitle")}>
          <button
            type="button"
            aria-label={t("close")}
            className="absolute inset-0 bg-[#050d20]/55 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />
          <div className="ba-fade-up absolute inset-x-0 bottom-0 flex max-h-[88dvh] min-h-0 flex-col rounded-t-3xl bg-background shadow-[0_-24px_60px_-20px_rgba(5,13,32,0.6)]">
            <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-border" aria-hidden="true" />
            <div className="flex shrink-0 items-center gap-3 px-5 pb-3 pt-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1e88e5] to-[#0b2545] text-base font-bold text-white">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold text-foreground">{user.name}</p>
                <p className="truncate text-sm text-muted-foreground">{roleLabel(user.role, locale)}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("close")}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="battend-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 pb-4">
              {ungrouped.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">{ungrouped.map(menuLink)}</div>
              ) : null}
              {groups.map((group) => (
                <section key={group.key} className="mt-5">
                  <h2 className="mb-2 px-1 text-sm font-bold text-muted-foreground">{tGroups(group.key)}</h2>
                  <div className="grid grid-cols-3 gap-2">{group.items.map(menuLink)}</div>
                </section>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-3 border-t border-border/70 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <LanguageSwitcher />
              <button
                type="button"
                onClick={onLogout}
                className="ms-auto inline-flex h-11 items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-4 text-sm font-semibold text-destructive"
              >
                <LogOut className="h-4 w-4 rtl:rotate-180" />
                {tHeader("logout")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(68px_+_env(safe-area-inset-bottom))] items-stretch justify-around border-t border-border/60 bg-background/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_30px_-20px_rgba(11,37,69,0.35)] backdrop-blur-xl md:hidden">
        {tabs.map((tab) => {
          const item = items.find((candidate) => candidate.href === tab.href);
          if (!item) return null;
          const Icon = item.icon;
          const active = tabIsActive(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 text-[12px] font-semibold transition-colors",
                active ? "text-brand-navy" : "text-muted-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="mobile-nav-active"
                  aria-hidden="true"
                  className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-gradient-to-r from-[#1e88e5] to-[#22d3ee]"
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                />
              ) : null}
              <span
                className={cn(
                  "flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                  active ? "bg-[#1e88e5]/12 text-[#0b5cab]" : "",
                )}
              >
                <Icon className="h-[22px] w-[22px]" />
              </span>
              <span>{t(tab.key)}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          className={cn(
            "relative flex flex-1 flex-col items-center justify-center gap-1 text-[12px] font-semibold",
            moreActive ? "text-brand-navy" : "text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "flex h-8 w-12 items-center justify-center rounded-full",
              moreActive ? "bg-[#1e88e5]/12 text-[#0b5cab]" : "",
            )}
          >
            <Menu className="h-[22px] w-[22px]" />
          </span>
          <span>{t("more")}</span>
        </button>
      </nav>
    </>
  );
}
