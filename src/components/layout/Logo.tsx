/**
 * TeamLano logo — pure SVG, no external assets.
 * A "T" whose stem turns into an "L", with one person (the dot) in its corner.
 * The same drawing is in public/logo.svg, public/favicon.svg and the app icon.
 */
import type { SVGProps } from "react";

export function Logo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="32" height="32" rx="8" fill="#0B2545" />
      <path d="M7.5 9H20.5M14 9V20.5C14 22.4 15.1 23.5 17 23.5H24.5" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="21.6" cy="15.9" r="2.7" fill="#1E88E5" />
    </svg>
  );
}
