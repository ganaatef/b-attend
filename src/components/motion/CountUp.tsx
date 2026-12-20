"use client";

/**
 * A number that counts up the first time it scrolls into view.
 * The real value is rendered on the server and stays put for visitors who
 * prefer reduced motion, so nothing depends on JavaScript to be readable.
 */
import { useEffect, useRef } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";

const format = (value: number) => new Intl.NumberFormat("en-US").format(value);

export function CountUp({
  value,
  duration = 1.6,
  suffix = "",
  className,
}: {
  value: number;
  duration?: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || !inView || reduce || value === 0) return;
    const controls = animate(0, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        // Write into React's own text node so later renders stay in sync.
        const text = node.firstChild;
        if (text && text.nodeType === Node.TEXT_NODE) text.nodeValue = `${format(Math.round(latest))}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [inView, reduce, value, duration, suffix]);

  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {`${format(value)}${suffix}`}
    </span>
  );
}
