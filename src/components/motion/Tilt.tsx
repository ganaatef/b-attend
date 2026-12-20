"use client";

/**
 * Pointer-driven 3D tilt with an optional soft glare.
 *
 * Deliberately tiny (no animation library) so the landing page stays light:
 * pointer moves write a transform once per frame and a CSS transition eases
 * it, which reads like a spring. The children are rendered on the server and
 * passed through untouched.
 *
 * - Mouse only: touch scrolling never tilts anything.
 * - Visitors who prefer reduced motion get a flat, still element.
 * - Only transform and opacity change.
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { prefersReducedMotion } from "./reduced-motion";

export function Tilt({
  children,
  className,
  innerClassName,
  max = 8,
  glare = false,
  lift = 0,
}: {
  children: React.ReactNode;
  /** Classes for the outer element that holds the perspective. */
  className?: string;
  /** Classes for the element that tilts (put the card surface here). */
  innerClassName?: string;
  /** Largest tilt in degrees. */
  max?: number;
  /** Soft light that follows the pointer. */
  glare?: boolean;
  /** Pixels to raise the element towards the viewer while hovered. */
  lift?: number;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLSpanElement>(null);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function apply(x: number, y: number, active: boolean) {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const inner = innerRef.current;
      if (inner) {
        inner.style.transform = active
          ? `rotateX(${((0.5 - y) * 2 * max).toFixed(2)}deg) rotateY(${((x - 0.5) * 2 * max).toFixed(2)}deg) translateZ(${lift}px)`
          : "";
      }
      const spot = spotRef.current;
      if (spot) {
        spot.style.opacity = active ? "1" : "0";
        spot.style.transform = `translate(${((x - 0.5) * 50).toFixed(1)}%, ${((y - 0.5) * 50).toFixed(1)}%)`;
      }
    });
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const outer = outerRef.current;
    if (!outer || event.pointerType !== "mouse" || prefersReducedMotion()) return;
    const rect = outer.getBoundingClientRect();
    apply((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, true);
  }

  return (
    <div
      ref={outerRef}
      className={cn("ba-perspective", className)}
      onPointerMove={onPointerMove}
      onPointerLeave={() => apply(0.5, 0.5, false)}
    >
      <div ref={innerRef} className={cn("ba-tilt relative h-full", innerClassName)}>
        {children}
        {glare ? (
          <span aria-hidden="true" className="ba-tilt__glare">
            <span ref={spotRef} className="ba-tilt__spot" />
          </span>
        ) : null}
      </div>
    </div>
  );
}
