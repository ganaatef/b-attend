/**
 * Distributed fixed-window rate limiter for Next.js proxy/middleware.
 *
 * Production must set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN so
 * multiple server instances share counters. Local memory is development fallback,
 * not a production security boundary.
 */

interface WindowBucket {
  count: number;
  resetAt: number;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

const store = new Map<string, WindowBucket>();
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [key, bucket] of store) {
    if (now > bucket.resetAt) store.delete(key);
  }
}

export function categoryForRateLimitPath(path: string): "auth" | "kiosk" | "api" | "general" {
  // Signing out is not a guess at a password; it must not run out of tries.
  if (path === "/api/auth/logout") return "api";
  if (
    path === "/login" ||
    path === "/signup" ||
    path === "/forgot-password" ||
    path === "/reset-password" ||
    path === "/accept-invite" ||
    path.startsWith("/api/auth/") ||
    path.startsWith("/api/mobile/auth/")
  ) return "auth";
  if (path === "/kiosk" || path.startsWith("/kiosk/") || path.startsWith("/api/kiosk/")) return "kiosk";
  if (path.startsWith("/api/")) return "api";
  return "general";
}

function checkRateLimitLocal(ip: string, category: string, limit: number, windowMs: number): RateLimitResult {
  cleanup();
  const key = `${ip}:${category}`;
  const now = Date.now();
  let bucket = store.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    store.set(key, bucket);
  }

  bucket.count++;
  if (bucket.count > limit) {
    return { allowed: false, remaining: 0, retryAfterMs: bucket.resetAt - now };
  }
  return { allowed: true, remaining: limit - bucket.count, retryAfterMs: 0 };
}

async function checkRateLimitRedis(
  ip: string,
  category: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult | null> {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!endpoint || !token) return null;

  const now = Date.now();
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const windowId = Math.floor(now / windowMs);
  const key = `battend:ratelimit:${category}:${windowId}:${ip}`;

  try {
    const response = await fetch(`${endpoint.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, windowSeconds + 5],
      ]),
      signal: AbortSignal.timeout(1000),
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as Array<{ result?: number | string; error?: string }>;
    const count = Number(payload[0]?.result);
    if (!Number.isFinite(count)) return null;

    const windowEndsAt = (windowId + 1) * windowMs;
    if (count > limit) {
      return { allowed: false, remaining: 0, retryAfterMs: Math.max(0, windowEndsAt - now) };
    }
    return { allowed: true, remaining: Math.max(0, limit - count), retryAfterMs: 0 };
  } catch {
    return null;
  }
}

export async function checkRateLimit(
  ip: string,
  path: string,
  limit: number,
  windowMs = 60_000,
  category: string = categoryForRateLimitPath(path),
): Promise<RateLimitResult> {
  return (await checkRateLimitRedis(ip, category, limit, windowMs))
    ?? checkRateLimitLocal(ip, category, limit, windowMs);
}

/** How many times this was counted in the current window, without counting again. */
export async function rateLimitCount(subject: string, category: string, windowMs = 60_000): Promise<number> {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (endpoint && token) {
    try {
      const response = await fetch(`${endpoint.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify([["GET", `battend:ratelimit:${category}:${Math.floor(Date.now() / windowMs)}:${subject}`]]),
        signal: AbortSignal.timeout(1000),
      });
      const [entry] = (response.ok ? await response.json() : []) as Array<{ result?: string | null; error?: string }>;
      if (entry && !entry.error) return Number(entry.result ?? 0) || 0;
    } catch {
      // The local count below.
    }
  }
  const bucket = store.get(`${subject}:${category}`);
  return bucket && Date.now() <= bucket.resetAt ? bucket.count : 0;
}

export function getRateLimitHeaders(
  limit: number,
  remaining: number,
  retryAfterMs: number,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(Math.max(0, remaining)),
  };
  if (retryAfterMs > 0) headers["Retry-After"] = String(Math.ceil(retryAfterMs / 1000));
  return headers;
}

export const RATE_LIMITS = {
  general: 120,
  api: 60,
  auth: 10,
  kiosk: 30,
  /** Signed-in people are counted one by one: a whole company can share one Wi-Fi address. */
  userGeneral: 300,
  userApi: 120,
  /** Staff app sign-ins from one address, e.g. everyone's first morning. Guessing is limited by the two rules around it. */
  staffLogin: 1000,
  /** Wrong passwords from one address; past this even a right one waits. */
  staffLoginFailures: 100,
} as const;

/** A paid SMS send must fail closed if the distributed limit is unavailable. */
export function checkStrictRateLimit(
  subject: string, category: string, limit: number, windowMs: number,
): Promise<RateLimitResult | null> {
  return checkRateLimitRedis(subject, category, limit, windowMs);
}

/** Atomic cooldown shared by every deployment instance. No local fallback. */
export async function reserveStrictCooldown(key: string, seconds: number): Promise<boolean | null> {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!endpoint || !token) return null;
  try {
    const response = await fetch(`${endpoint.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([["SET", `battend:cooldown:${key}`, "1", "NX", "EX", seconds]]),
      signal: AbortSignal.timeout(1000),
    });
    if (!response.ok) return null;
    const [entry] = await response.json() as Array<{ result?: unknown; error?: string }>;
    if (!entry || entry.error) return null;
    return entry.result === "OK" ? true : entry.result === null ? false : null;
  } catch {
    return null;
  }
}
