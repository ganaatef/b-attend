/**
 * PageHeader — the title band at the top of every signed-in page.
 *
 * Server-renderable (no hooks), so server pages and client forms can both use
 * it. Decoration (soft glow, dot grid, gradient icon tile) is pure CSS from
 * globals.css (.ba-page-header, .ba-tile); the entrance is the CSS .ba-enter
 * animation, which reduced-motion visitors never see.
 */
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PageHeaderBack {
  href: string;
  label: React.ReactNode;
}

/** Drop the arrows some translations carry ("← Employees"); the icon draws one. */
function cleanBackLabel(label: React.ReactNode): React.ReactNode {
  if (typeof label !== "string") return label;
  return label.replace(/^\s*[←→]\s*/, "").replace(/\s*[←→]\s*$/, "");
}

export function PageHeader({
  title,
  description,
  icon: Icon,
  back,
  actions,
  eyebrow,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  back?: PageHeaderBack;
  /** Buttons or links on the trailing side (wrap under the title on phones). */
  actions?: React.ReactNode;
  /** Small label above the title. */
  eyebrow?: React.ReactNode;
  /** Extra row under the title, e.g. status badges. */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("ba-page-header ba-enter px-4 py-4 sm:px-6 sm:py-5", className)}>
      <span aria-hidden="true" className="ba-page-header__dots" />
      {back ? (
        <Link
          href={back.href}
          className="group mb-3 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5 rtl:rotate-180 rtl:group-hover:translate-x-0.5" aria-hidden="true" />
          {cleanBackLabel(back.label)}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
          {Icon ? (
            <span className="ba-tile h-10 w-10 rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl" aria-hidden="true">
              <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            {eyebrow ? (
              <p className="mb-0.5 text-xs font-semibold text-[var(--ba-accent-text)]">{eyebrow}</p>
            ) : null}
            <h1 className="break-words text-xl font-bold leading-tight tracking-tight text-foreground sm:text-2xl">{title}</h1>
            {description ? (
              <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</div>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
        ) : null}
      </div>
      {children ? <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

/** A section title inside a page (h2), with optional trailing action. */
export function SectionTitle({
  children,
  action,
  icon: Icon,
  className,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        {Icon ? (
          <span className="ba-tile h-7 w-7 rounded-lg" aria-hidden="true">
            <Icon className="h-3.5 w-3.5" />
          </span>
        ) : null}
        {children}
      </h2>
      {action}
    </div>
  );
}
