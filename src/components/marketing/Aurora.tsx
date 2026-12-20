/**
 * Animated aurora backdrop for dark ("ink") sections: three drifting light
 * blobs, a masked grid and film grain. Pure CSS, server-rendered, decorative.
 * The blobs stand still for visitors who prefer reduced motion, and always
 * with `still` (used inside the app, where calm matters more).
 */
import { cn } from "@/lib/utils";

export function Aurora({ className, grid = true, still = false }: { className?: string; grid?: boolean; still?: boolean }) {
  return (
    <div aria-hidden="true" className={cn("ba-aurora", still && "ba-aurora--still", className)}>
      <div className="ba-aurora__blob ba-aurora__blob--a" />
      <div className="ba-aurora__blob ba-aurora__blob--b" />
      <div className="ba-aurora__blob ba-aurora__blob--c" />
      {grid ? <div className="ba-grid" /> : null}
      <div className="ba-grain" />
    </div>
  );
}

/** Small pill above a section title. */
export function Eyebrow({ children, tone = "light", className }: { children: React.ReactNode; tone?: "light" | "dark"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold",
        tone === "dark"
          ? "border border-white/15 bg-white/5 text-sky-200"
          : "border border-brand-accent/20 bg-brand-accent/10 text-[#0b5cab]",
        className,
      )}
    >
      <span className={cn("inline-block h-1.5 w-1.5 rounded-full", tone === "dark" ? "bg-cyan-300" : "bg-brand-accent")} />
      {children}
    </span>
  );
}
