/**
 * Post-login redirect targets must stay on this site. A bare startsWith("/")
 * check also accepts "//evil.example" and "/\\evil.example", which browsers
 * treat as another origin (open redirect after login).
 */
export function safeRedirectPath(next: string | null | undefined, fallback: string): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 2048) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    const url = new URL(next, "https://b-attend.invalid");
    if (url.origin !== "https://b-attend.invalid") return fallback;
  } catch {
    return fallback;
  }
  return next;
}
