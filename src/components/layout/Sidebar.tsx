"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { ChevronDown } from "lucide-react";
import { motion } from "framer-motion";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";
import { NAV_GROUP_ORDER, activeHref, navItemsFor, roleLabel, type NavItem, type NavGroupKey } from "./nav-items";

export interface SidebarUser {
  name: string;
  email: string;
  role: string;
  kind: "platform" | "tenant";
  permissions?: string[];
}

export function Sidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tGroups = useTranslations("navGroups");
  const locale = useLocale();

  const items = navItemsFor(user);
  const currentHref = activeHref(pathname, items);
  const ungrouped = items.filter((item) => !item.group);
  const groups = NAV_GROUP_ORDER
    .map((key) => ({ key, items: items.filter((item) => item.group === key) }))
    .filter((group) => group.items.length > 0);
  // Explicit open/closed choices; a section without one is open only while it holds the current page.
  const [openGroups, setOpenGroups] = useState<Partial<Record<NavGroupKey, boolean>>>({});

  function renderLink(item: NavItem) {
    const Icon = item.icon;
    const active = item.href === currentHref;
    return (
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sky-400/80",
          active
            ? "text-white"
            : "text-sidebar-foreground/75 hover:bg-white/[0.06] hover:text-white",
        )}
      >
        {active ? (
          // Shared layoutId: the highlight glides from the old item to the new one.
          <motion.span
            layoutId="sidebar-active-item"
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#1e88e5]/35 via-[#1e88e5]/15 to-white/[0.04] ring-1 ring-inset ring-white/10 rtl:bg-gradient-to-l"
            style={{ borderRadius: 8 }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
          >
            <span className="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-sky-300 shadow-[0_0_12px_2px_rgba(56,189,248,0.7)]" />
          </motion.span>
        ) : null}
        <Icon
          className={cn(
            "relative h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            active ? "text-sky-300" : "group-hover:scale-110",
          )}
        />
        <span className="relative flex-1">{t(item.labelKey as any)}</span>
        {item.badge ? (
          <span className="relative rounded bg-sidebar-foreground/10 px-1.5 py-0.5 text-xs font-medium uppercase tracking-wider text-sidebar-foreground/60">
            {item.badge}
          </span>
        ) : null}
      </Link>
    );
  }

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-sidebar-border bg-sidebar bg-[linear-gradient(180deg,#0b2545_0%,#081d3b_45%,#06122a_100%)] text-sidebar-foreground md:flex">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(80%_100%_at_50%_0%,rgba(30,136,229,0.28),transparent)]"
      />
      <div className="relative flex h-16 shrink-0 items-center gap-2.5 border-b border-sidebar-border px-5">
        <span className="relative">
          <span aria-hidden="true" className="absolute -inset-1.5 rounded-xl bg-[#1e88e5]/35 blur-md" />
          <Logo className="relative h-8 w-8 rounded-lg ring-1 ring-white/15" />
        </span>
        <span className="text-base font-bold tracking-tight text-white">TeamLano</span>
      </div>
      <nav className="battend-scroll relative min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {ungrouped.map((item) => (
            <li key={item.href}>{renderLink(item)}</li>
          ))}
        </ul>
        {groups.map(({ key, items: groupItems }) => {
          const open = openGroups[key] ?? groupItems.some((item) => item.href === currentHref);
          return (
            <div key={key} className="mt-4">
              <button
                type="button"
                onClick={() => setOpenGroups((current) => ({ ...current, [key]: !open }))}
                aria-expanded={open}
                className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/55 outline-none transition-colors hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sky-400/80"
              >
                <span className="flex-1 text-start">{tGroups(key)}</span>
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", open ? "rotate-0" : "-rotate-90 rtl:rotate-90")} />
              </button>
              {open ? (
                <ul className="ba-fade-down mt-1 space-y-1">
                  {groupItems.map((item) => (
                    <li key={item.href}>{renderLink(item)}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </nav>
      <div className="relative shrink-0 border-t border-sidebar-border px-4 py-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/[0.06]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1e88e5] to-[#2dd4bf] text-xs font-bold text-white shadow-md shadow-sky-500/30">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <p className="truncate text-xs uppercase tracking-wider text-sidebar-foreground/60">{roleLabel(user.role, locale)}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
