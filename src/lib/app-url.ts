/**
 * Canonical public origin for links included in transactional emails and
 * signed mobile documents. During domain migration the production-only
 * public URL takes priority; APP_URL remains compatible with previews.
 * Never derive email links from an untrusted request Host header.
 */
export function canonicalAppUrl(fallback = "http://localhost:3000"): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.APP_URL?.trim() || fallback).replace(/\/$/, "");
}
