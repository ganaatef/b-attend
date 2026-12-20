"use client";

/**
 * A number that counts up the first time it scrolls into view.
 * The real value is rendered on the server and stays put for visitors who
 * prefer reduced motion, so nothing depends on JavaScript to be readable.
 * No animation library: an IntersectionObserver and requestAnimationFrame.
 */
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./reduced-motion";

const format = (value: number) => new Intl.NumberFormat("en-US").format(value);

export function CountUp({
  value,
  duration = 1.6,
  suffix = "",
  className,
}: {
  value: number;
  /** Seconds. */
  duration?: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const finalText = `${format(value)}${suffix}`;

  useEffect(() => {
    const node = ref.current;
    const text = node?.firstChild;
    if (!node || !text || text.nodeType !== Node.TEXT_NODE || value === 0) return;
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;

    let raf = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        let start = 0;
        const step = (now: number) => {
          if (!start) start = now;
          const progress = Math.min(1, (now - start) / (duration * 1000));
          const eased = 1 - Math.pow(1 - progress, 4);
          text.nodeValue = `${format(Math.round(value * eased))}${suffix}`;
          if (progress < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(node);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      // Always leave the latest real value on screen (React has already
      // written the new one into data-value by the time this runs).
      text.nodeValue = node.dataset.value ?? text.nodeValue;
    };
  }, [value, duration, suffix]);

  return (
    <span ref={ref} data-value={finalText} className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {finalText}
    </span>
  );
}
