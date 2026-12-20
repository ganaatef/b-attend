"use client";

/**
 * Mobile bottom nav — shown on screens < md.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LayoutDashboard, Clock, CalendarDays, CheckSquare, User as UserIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

const items = [
  { href: "/dashboard", labelKey: "home" as const, icon: LayoutDashboard },
  { href: "/today", labelKey: "today" as const, icon: Clock },
  { href: "/schedules", labelKey: "schedules" as const, icon: CalendarDays },
  { href: "/approvals", labelKey: "requests" as const, icon: CheckSquare },
  { href: "/profile", labelKey: "profile" as const, icon: UserIcon },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const t = useTranslations("mobileNav");
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-border/60 bg-background/85 shadow-[0_-12px_30px_-20px_rgba(11,37,69,0.35)] backdrop-blur-xl md:hidden">
      {items.map((it) => {
        const active = pathname === it.href || pathname.startsWith(it.href + "/");
        const Icon = it.icon;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-1 flex-col items-center justify-center gap-1 self-stretch text-xs font-medium transition-colors",
              active ? "text-brand-navy" : "text-muted-foreground",
            )}
          >
            {active ? (
              <motion.span
                layoutId="mobile-nav-active"
                aria-hidden="true"
                className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-gradient-to-r from-[#1e88e5] to-[#22d3ee] shadow-[0_2px_10px_rgba(30,136,229,0.6)]"
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              />
            ) : null}
            <span
              className={cn(
                "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                active ? "bg-brand-accent/12 text-[#0b5cab]" : "",
              )}
            >
              <Icon className="h-5 w-5" />
            </span>
            <span>{t(it.labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
