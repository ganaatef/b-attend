"use client";

/**
 * Pointer-driven 3D tilt. The children are rendered on the server and simply
 * passed through, so this adds only a small client wrapper.
 *
 * - Mouse only: touch scrolling never tilts anything.
 * - Visitors who prefer reduced motion get a flat, still element.
 * - Only transform (and the glare's opacity) change.
 */
import { useRef } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/utils";

const SPRING = { stiffness: 150, damping: 18, mass: 0.6 };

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
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const active = useMotionValue(0);

  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), SPRING);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), SPRING);
  const z = useSpring(useTransform(active, [0, 1], [0, lift]), SPRING);
  const glareOpacity = useSpring(active, SPRING);
  const gx = useTransform(px, (v) => `${v * 100}%`);
  const gy = useTransform(py, (v) => `${v * 100}%`);
  const glareBg = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, rgba(255,255,255,0.35), transparent 45%)`;

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (reduce || event.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    px.set((event.clientX - rect.left) / rect.width);
    py.set((event.clientY - rect.top) / rect.height);
    active.set(1);
  }

  function onPointerLeave() {
    px.set(0.5);
    py.set(0.5);
    active.set(0);
  }

  // One markup for server and client (the preference is only known in the
  // browser); with reduced motion the handlers do nothing and it stays flat.
  return (
    <div
      ref={ref}
      className={cn("ba-perspective", className)}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <motion.div
        className={cn("ba-preserve relative h-full", innerClassName)}
        style={{ rotateX, rotateY, z }}
      >
        {children}
        {glare ? (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit]"
            style={{ background: glareBg, opacity: glareOpacity }}
          />
        ) : null}
      </motion.div>
    </div>
  );
}
