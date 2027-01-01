/**
 * TeamLano Next.js 16 proxy — stateless route protection + distributed abuse
 * protection. Live tenant/subscription state remains a server-side authorization
 * concern so billing suspension revokes operational access centrally.
 */

import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { checkRateLimit, getRateLimitHeaders, categoryForRateLimitPath, RATE_LIMITS } from "@/lib/rate-limit";

import { DEMO_READ_ONLY_HEADER, REQUEST_METHOD_HEADER } from "@/lib/auth/demo";

const COOKIE_NAME = "battend_session";
/** As in src/lib/auth/session.ts. */
const MOBILE_TOKEN_AUDIENCE = "battend-staff-mobile";

function getSecret(): Uint8Array {
  const raw = process.env.SESSION_SECRET;
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set in production. Generate a 32+ character secret and set it as an environment variable.");
    }
    console.warn("[proxy] WARNING: SESSION_SECRET is not set. Using an insecure development default.");
    return new TextEncoder().encode("dev-secret-change-me-in-production-please-use-32+chars");
  }
  return new TextEncoder().encode(raw);
}

const PUBLIC_ROUTES = new Set([
  "/",
  "/pricing",
  "/features",
  "/contact",
  "/request-demo",
  "/signup",
  "/login",
  "/forgot-password",
  "/install-admin",
  "/admin-pwa/manifest.webmanifest",
  "/admin-pwa/sw.js",
  "/admin-pwa/icon-180.png",
  "/admin-pwa/icon-192.png",
  "/admin-pwa/icon-512.png",
  "/reset-password",
  "/accept-invite",
  "/legal/privacy",
  "/legal/terms",
]);

const PUBLIC_PREFIXES = [
  "/api/health",
  "/api/ready",
  "/api/public/",
  "/api/auth/",
  "/api/mobile/",
  "/legal/",
  // Signed, short-lived print links opened from the staff app (checked in the page).
  "/print/s/",
  "/_next/",
  "/favicon.ico",
  "/favicon.svg",
  "/logo.svg",
  "/robots.txt",
];

type ProxySession = { userId: string | null; kind: string; role: string; tenantId?: string; demo: boolean };

async function verifyToken(token: string): Promise<ProxySession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return {
      userId: typeof payload.sub === "string" ? payload.sub : null,
      kind: typeof payload.kind === "string" ? payload.kind : "platform",
      role: typeof payload.role === "string" ? payload.role : "",
      tenantId: typeof payload.tenantId === "string" ? payload.tenantId : undefined,
      demo: payload.demo === true,
    };
  } catch {
    return null;
  }
}

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || req.headers.get("x-real-ip")
    || "unknown";
}

/** The staff app's signed token, when the request carries a valid one. */
async function staffAppUser(req: NextRequest): Promise<string | null> {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  try {
    const { payload } = await jwtVerify(authorization.slice(7).trim(), getSecret(), { audience: MOBILE_TOKEN_AUDIENCE });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/**
 * Whose requests are counted and how many a minute they get: the signed-in
 * person, else the network address. Password attempts always count per address.
 */
async function rateRule(req: NextRequest, session: ProxySession | null): Promise<{ subject: string; category: string; limit: number }> {
  const path = req.nextUrl.pathname;
  const ip = getClientIp(req);
  let category = categoryForRateLimitPath(path);
  if (path === "/api/mobile/auth/login") return { subject: ip, category: "staff-login", limit: RATE_LIMITS.staffLogin };
  // Looking at the sign-in page is not an attempt.
  if (category === "auth" && req.method === "GET" && !path.startsWith("/api/")) category = "general";
  if (category === "api" || category === "general") {
    // Demo visitors all share one login, so they stay apart by address.
    const user = session && !session.demo ? session.userId : path.startsWith("/api/mobile/") ? await staffAppUser(req) : null;
    if (user) return { subject: `user:${user}`, category, limit: category === "api" ? RATE_LIMITS.userApi : RATE_LIMITS.userGeneral };
  }
  return { subject: ip, category, limit: RATE_LIMITS[category] };
}

function withRateHeaders(response: NextResponse, remaining: number) {
  response.headers.set("X-RateLimit-Remaining", String(remaining));
  return response;
}

/** Carry on, telling the app the real request method (see REQUEST_METHOD_HEADER). */
function pass(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set(REQUEST_METHOD_HEADER, req.method);
  return NextResponse.next({ request: { headers } });
}

function apiUnauthorized(status: 401 | 403, remaining: number) {
  return withRateHeaders(
    NextResponse.json({ error: status === 401 ? "UNAUTHORIZED" : "FORBIDDEN" }, { status }),
    remaining,
  );
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const session = token ? await verifyToken(token) : null;
  const { subject, category, limit } = await rateRule(req, session);
  const rl = await checkRateLimit(subject, pathname, limit, 60_000, category);

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED", message: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: getRateLimitHeaders(limit, 0, rl.retryAfterMs),
      },
    );
  }

  if (PUBLIC_ROUTES.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return withRateHeaders(pass(req), rl.remaining);
  }

  const isApi = pathname.startsWith("/api/");
  if (session?.demo && req.method !== "GET" && req.method !== "HEAD") {
    const refused = NextResponse.json({ error: "DEMO_READ_ONLY" }, { status: 403 });
    refused.headers.set(DEMO_READ_ONLY_HEADER, "1");
    return withRateHeaders(refused, rl.remaining);
  }

  if (!session) {
    if (isApi) return apiUnauthorized(401, rl.remaining);
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", `${pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  // The native platform-admin shell may only navigate authenticated platform
  // screens. The tag is a restrictive UX guard, not an authentication factor.
  // Normal employee browsers and staff apps are unaffected.
  if (session.kind === "tenant" && req.headers.get("user-agent")?.includes("TeamLanoAdmin/")) {
    if (isApi) return apiUnauthorized(403, rl.remaining);
    const login = req.nextUrl.clone();
    login.pathname = "/login";
    login.search = "?next=/admin";
    return NextResponse.redirect(login);
  }

  if (pathname === "/api/platform-admin/push") {
    if (session.kind !== "platform") return apiUnauthorized(403, rl.remaining);
    return withRateHeaders(pass(req), rl.remaining);
  }

  if (pathname.startsWith("/admin")) {
    if (session.kind !== "platform") {
      if (isApi) return apiUnauthorized(403, rl.remaining);
      const home = req.nextUrl.clone();
      home.pathname = "/dashboard";
      home.search = "";
      return NextResponse.redirect(home);
    }
    return withRateHeaders(pass(req), rl.remaining);
  }

  if (pathname === "/change-password") {
    return withRateHeaders(pass(req), rl.remaining);
  }

  if (session.kind !== "tenant" || !session.tenantId) {
    if (isApi) return apiUnauthorized(403, rl.remaining);
    const home = req.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    return NextResponse.redirect(home);
  }

  return withRateHeaders(pass(req), rl.remaining);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|favicon.svg|logo.svg|robots.txt|app$|app/|screens/|api/queue/).*)"],
};
