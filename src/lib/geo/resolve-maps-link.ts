/**
 * Follows a Google Maps share link (maps.app.goo.gl/…, goo.gl/maps/…) to the
 * full Google Maps address and reads the coordinates from it.
 *
 * Only Google Maps hosts are ever requested, on every hop, so this cannot be
 * pointed at internal addresses. Redirects are followed by hand (max 5) and
 * the body is read only when the final address carries no coordinates.
 */
import { parseLocationInput, isValidLatLng, type ParsedLocation } from "./parse-location";

const ALLOWED_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "www.google.com",
  "google.com",
  "www.google.com.eg",
  "google.com.eg",
  "maps.google.com.eg",
  "consent.google.com",
]);

const MAX_HOPS = 5;
const TIMEOUT_MS = 6000;
const MAX_BODY_BYTES = 600_000;

export function isAllowedMapsUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) return null;
  if (url.hostname === "goo.gl" && !url.pathname.startsWith("/maps")) return null;
  url.protocol = "https:";
  return url;
}

/** Google's consent page carries the real address in ?continue=. */
function unwrapConsent(url: URL): string {
  if (url.hostname === "consent.google.com") {
    const next = url.searchParams.get("continue");
    if (next) return next;
  }
  return url.toString();
}

/** Coordinates Google prints into a Maps page when the address has none. */
function coordinatesFromHtml(html: string): ParsedLocation {
  const patterns = [
    /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /center=(-?\d{1,3}\.\d+)(?:%2C|,)(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/,
    /\[null,null,(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)\]/,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (isValidLatLng(latitude, longitude)) return { ok: true, latitude, longitude };
  }
  return { ok: false, reason: "not_found" };
}

export type ResolveFetch = (url: string, init: RequestInit) => Promise<Response>;

export async function resolveMapsLink(raw: string, fetchImpl: ResolveFetch = fetch): Promise<ParsedLocation> {
  const direct = parseLocationInput(raw);
  if (direct.ok || direct.reason !== "short_link") return direct;

  let current = isAllowedMapsUrl(raw);
  if (!current) return { ok: false, reason: "not_found" };

  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const address = unwrapConsent(current);
    const fromAddress = parseLocationInput(decodeURIComponent(address));
    if (fromAddress.ok) return fromAddress;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(address, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (TeamLano branch location)", "Accept-Language": "en" },
      });
    } catch {
      clearTimeout(timer);
      return { ok: false, reason: "not_found" };
    }
    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { ok: false, reason: "not_found" };
      const next = isAllowedMapsUrl(new URL(location, address).toString());
      if (!next) return { ok: false, reason: "not_found" };
      current = next;
      continue;
    }

    if (!response.ok || !response.body) return { ok: false, reason: "not_found" };
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = "";
    while (html.length < MAX_BODY_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => undefined);
    return coordinatesFromHtml(html);
  }
  return { ok: false, reason: "not_found" };
}
