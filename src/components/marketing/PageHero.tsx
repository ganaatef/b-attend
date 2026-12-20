/**
 * Dark aurora band at the top of public pages (features, pricing, forms).
 * Server component; the entrance is a CSS animation, so the title is never
 * hidden waiting for JavaScript.
 */
import { Aurora, Eyebrow } from "./Aurora";
import { cn } from "@/lib/utils";

export function PageHero({
  title,
  subtitle,
  eyebrow,
  className,
  overlap = false,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  className?: string;
  /** Leave room at the bottom for a card that overlaps the band. */
  overlap?: boolean;
}) {
  return (
    <section className={cn("ba-ink relative isolate overflow-hidden", className)}>
      <Aurora />
      <div
        className={cn(
          "relative z-10 mx-auto max-w-3xl px-4 pt-14 text-center sm:px-6 sm:pt-20 lg:px-8",
          overlap ? "pb-28 sm:pb-32" : "pb-14 sm:pb-20",
        )}
      >
        {eyebrow ? (
          <div className="ba-enter mb-5">
            <Eyebrow tone="dark">{eyebrow}</Eyebrow>
          </div>
        ) : null}
        <h1
          className="ba-enter text-balance text-3xl font-bold tracking-tight text-white sm:text-5xl"
          style={{ "--d": "80ms", lineHeight: 1.2 } as React.CSSProperties}
        >
          <span className="ba-gradient-text">{title}</span>
        </h1>
        {subtitle ? (
          <p
            className="ba-enter mx-auto mt-4 max-w-2xl text-pretty text-sm text-slate-300 sm:text-lg"
            style={{ "--d": "180ms" } as React.CSSProperties}
          >
            {subtitle}
          </p>
        ) : null}
      </div>
      <div className="ba-horizon bottom-0" />
    </section>
  );
}
