/**
 * StatCard — a metric tile: gradient icon tile, big number that counts up
 * once on first view (CountUp renders the real value on the server), and an
 * optional hint line. Put several in a <StatGrid> for a staggered entrance.
 */
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { CountUp } from "@/components/motion/CountUp";
import { cn } from "@/lib/utils";

export type StatTone = "brand" | "success" | "warning" | "danger" | "info" | "neutral";

const toneTile: Record<StatTone, string> = {
  brand: "",
  success: "ba-tile--success",
  warning: "ba-tile--warning",
  danger: "ba-tile--danger",
  info: "ba-tile--info",
  neutral: "ba-tile--neutral",
};

const toneValue: Record<StatTone, string> = {
  brand: "text-foreground",
  success: "text-emerald-700 dark:text-emerald-400",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-red-700 dark:text-red-400",
  info: "text-cyan-800 dark:text-cyan-300",
  neutral: "text-foreground",
};

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "brand",
  suffix,
  href,
  highlight,
  className,
}: {
  label: React.ReactNode;
  /** Numbers count up; anything else renders as given. */
  value: number | string | React.ReactNode;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  tone?: StatTone;
  suffix?: string;
  /** Makes the whole card a link. */
  href?: string;
  /** Draw attention (e.g. pending items > 0). */
  highlight?: boolean;
  className?: string;
}) {
  // Something that needs attention reads as a warning unless a tone was chosen.
  if (highlight && tone === "brand") tone = "warning";

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold leading-snug text-muted-foreground">{label}</p>
        {Icon ? (
          <span className={cn("ba-tile h-10 w-10 shrink-0 rounded-xl", toneTile[tone])} aria-hidden="true">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "mt-2 font-bold leading-tight tracking-tight [overflow-wrap:anywhere]",
          typeof value === "number" ? "text-3xl" : "text-xl sm:text-2xl",
          toneValue[tone],
        )}
      >
        {typeof value === "number" ? <CountUp value={value} suffix={suffix} duration={1.1} /> : value}
      </p>
      {hint ? <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{hint}</p> : null}
    </>
  );

  const surface = cn(
    "ba-metric ba-hover-lift group block h-full rounded-2xl border bg-card p-4 shadow-[var(--shadow-card)] sm:p-5",
    highlight ? "border-amber-300/80 bg-amber-50/50 dark:border-amber-500/40 dark:bg-amber-500/5" : "border-border/80",
    toneTile[tone],
    className,
  );

  if (href) {
    return (
      <Link href={href} className={cn(surface, "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50")}>
        {body}
      </Link>
    );
  }
  return <div className={surface}>{body}</div>;
}

/** Responsive grid of StatCards whose children fade and rise in one by one. */
export function StatGrid({
  children,
  className,
  columns = 4,
}: {
  children: React.ReactNode;
  className?: string;
  columns?: 2 | 3 | 4 | 5 | 6;
}) {
  const cols: Record<number, string> = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
    5: "sm:grid-cols-3 xl:grid-cols-5",
    6: "sm:grid-cols-3 xl:grid-cols-6",
  };
  return <div className={cn("ba-stagger grid grid-cols-2 gap-3 sm:gap-4", cols[columns], className)}>{children}</div>;
}
