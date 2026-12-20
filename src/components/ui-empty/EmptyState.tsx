/**
 * Empty state — used across operational pages when no data exists.
 *
 * A soft illustration drawn with SVG and CSS (no images): a stack of faint
 * cards behind the page's icon in a gradient tile. It floats gently for
 * visitors who allow motion.
 */
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon: Icon = Inbox, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-gradient-to-b from-muted/40 to-transparent px-6 py-10 text-center sm:py-12",
        className
      )}
    >
      <div className="ba-empty-art mb-4" aria-hidden="true">
        <span className="ba-empty-art__halo" />
        <svg viewBox="0 0 120 88" className="absolute inset-0 h-full w-full" fill="none">
          <rect x="18" y="22" width="84" height="54" rx="10" className="fill-card stroke-border" strokeWidth="1.5" transform="rotate(-6 60 49)" />
          <rect x="18" y="18" width="84" height="54" rx="10" className="fill-card stroke-border" strokeWidth="1.5" transform="rotate(4 60 45)" />
          <rect x="24" y="30" width="34" height="5" rx="2.5" className="fill-muted" />
          <rect x="24" y="41" width="52" height="5" rx="2.5" className="fill-muted" />
          <rect x="24" y="52" width="24" height="5" rx="2.5" className="fill-muted" />
          <circle cx="104" cy="14" r="3" className="fill-[var(--ba-tile-to)]" opacity="0.35" />
          <circle cx="12" cy="70" r="2" className="fill-[var(--ba-tile-to)]" opacity="0.3" />
        </svg>
        <span className="ba-empty-art__float absolute inset-x-0 -bottom-1 flex justify-center">
          <span className="ba-tile h-11 w-11 rounded-2xl ring-4 ring-card">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        </span>
      </div>
      <h3 className="mt-2 text-sm font-semibold text-foreground">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
