/**
 * Demo mode is on only when NEXT_PUBLIC_DEMO_MODE is exactly "true".
 * Next.js inlines NEXT_PUBLIC_* values at build time, so production builds
 * (where the variable is unset or "false") never show demo-only UI.
 */
export function isDemoMode(value: string | undefined = process.env.NEXT_PUBLIC_DEMO_MODE): boolean {
  return value === "true";
}
