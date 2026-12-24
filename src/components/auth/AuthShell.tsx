/**
 * Full-screen frame for sign-in style pages: a dark aurora background with a
 * light glass card in the middle. Server component; purely visual — the
 * forms inside keep their own fields and actions.
 */
import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { Aurora } from "@/components/marketing/Aurora";
import { cn } from "@/lib/utils";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  icon,
  width = "md",
  brand = true,
  as: Tag = "div",
  dir,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Replaces the logo above the title. */
  icon?: React.ReactNode;
  width?: "md" | "lg";
  /** Show the TeamLano name under the logo. */
  brand?: boolean;
  as?: "div" | "main";
  dir?: "rtl" | "ltr";
}) {
  return (
    <Tag dir={dir} className="ba-ink relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <Aurora />
      <div className={cn("relative z-10 w-full space-y-6", width === "lg" ? "max-w-lg" : "max-w-md")}>
        <div className="ba-enter flex flex-col items-center gap-3 text-center">
          {icon ?? (
            <Link href="/" aria-label="TeamLano" className="ba-on-dark group relative rounded-2xl">
              <span aria-hidden="true" className="absolute -inset-3 rounded-3xl bg-[#1e88e5]/40 blur-xl transition-opacity group-hover:opacity-80" />
              <Logo className="relative h-12 w-12 rounded-xl ring-1 ring-white/20" />
            </Link>
          )}
          {brand ? (
            title ? (
              <p className="text-lg font-bold tracking-tight text-white">TeamLano</p>
            ) : (
              <h1 className="text-xl font-bold tracking-tight text-white">TeamLano</h1>
            )
          ) : null}
          {title ? (
            <h1 className="text-balance text-2xl font-bold text-white" style={{ lineHeight: 1.3 }}>
              <span className="ba-gradient-text">{title}</span>
            </h1>
          ) : null}
          {subtitle ? <p className="max-w-sm text-sm text-slate-300">{subtitle}</p> : null}
        </div>
        <div className="ba-glass-card ba-enter-scale rounded-3xl p-6 sm:p-8" style={{ "--d": "120ms" } as React.CSSProperties}>
          {children}
        </div>
        {footer ? (
          <div className="ba-enter text-center text-sm text-slate-300" style={{ "--d": "220ms" } as React.CSSProperties}>
            {footer}
          </div>
        ) : null}
      </div>
    </Tag>
  );
}

/** Link style for the footer line under the glass card. */
export const authFooterLinkClass = "ba-on-dark rounded font-semibold text-sky-300 underline-offset-4 hover:text-sky-200 hover:underline";
