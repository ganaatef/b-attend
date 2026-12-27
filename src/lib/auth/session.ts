/**
 * TeamLano session — signed HttpOnly browser cookie plus a separately-audienced
 * native employee bearer token.
 *
 * Browser sessions are authorization hints, never the source of truth for live
 * identity state. Tenant and platform roles are reloaded from the database on
 * every authenticated request so suspension, deletion and role demotion take
 * effect immediately without waiting for the JWT cookie to expire.
 */

import { SignJWT, jwtVerify } from "jose";
import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { REQUEST_METHOD_HEADER } from "@/lib/auth/demo";
import { db } from "@/lib/db";
import { revokePlatformPushSession } from "./platform-push-session";
import { isTenantOperationalState } from "@/lib/auth/subscription-state";

const COOKIE_NAME = "battend_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
const SESSION_VERSION = 1;
const MOBILE_TOKEN_AUDIENCE = "battend-staff-mobile";

function getSecret(): Uint8Array {
  const raw = process.env.SESSION_SECRET;
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set in production. Generate a 32+ character secret and set it as an environment variable.");
    }
    console.warn("[auth] WARNING: SESSION_SECRET is not set. Using an insecure default for development only. Do NOT use in production.");
    return new TextEncoder().encode("dev-secret-change-me-in-production-please-use-32+chars");
  }
  return new TextEncoder().encode(raw);
}

export type SessionKind = "platform" | "tenant";

export interface SessionPayload {
  sub: string;
  kind: SessionKind;
  role: string;
  name: string;
  email: string;
  tenantId?: string;
  sessionVersion?: number;
  phoneBindingVersion?: string; // Native phone-login token only.
  /** The public demo: may look at everything, change nothing. */
  demo?: boolean;
}

export interface SessionTokenPayload extends SessionPayload {
  iat: number;
  exp: number;
}

export type SessionData = SessionPayload;

async function sign(payload: SessionPayload): Promise<string> {
  const jwt = new SignJWT({ ...payload, sessionVersion: SESSION_VERSION })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`);
  // Distinct platform browser sessions even if one admin signs in on two
  // phones within the same second; a push logout tombstone revokes one session.
  if (payload.kind === "platform") jwt.setJti(randomUUID());
  return jwt.sign(getSecret());
}

async function verify(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    const typed = payload as unknown as SessionTokenPayload;
    if (typed.sessionVersion !== undefined && typed.sessionVersion < SESSION_VERSION) return null;
    return typed;
  } catch {
    return null;
  }
}

/** Issues a bearer token specifically for the native employee application. */
export async function createMobileSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload, sessionVersion: SESSION_VERSION, channel: "mobile" })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(MOBILE_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(getSecret());
}

export async function verifyMobileSessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { audience: MOBILE_TOKEN_AUDIENCE });
    if (payload.channel !== "mobile") return null;
    const typed = payload as unknown as SessionTokenPayload;
    if (typed.sessionVersion !== undefined && typed.sessionVersion < SESSION_VERSION) return null;
    return typed;
  } catch {
    return null;
  }
}

async function readVerifiedCookie(): Promise<SessionTokenPayload | null> {
  const c = await cookies();
  const token = c.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await verify(token);
  // The proxy stamps the real method. A demo visitor has no identity outside
  // plain page views, so no action or endpoint can act for them.
  if (session?.demo && (await headers()).get(REQUEST_METHOD_HEADER) !== "GET") return null;
  return session;
}

type LiveIdentity = { role: string; name: string; email: string };

/**
 * A token issued before the user's last password change must stop working, so
 * a stolen cookie or mobile token dies when the password is reset or changed.
 * JWT iat has one-second resolution, hence the small tolerance.
 */
const PASSWORD_CHANGE_TOLERANCE_MS = 2000;

export function sessionPredatesPasswordChange(
  issuedAtSeconds: number | undefined,
  lastPasswordChangeAt: Date | null | undefined,
): boolean {
  if (!lastPasswordChangeAt) return false;
  if (typeof issuedAtSeconds !== "number") return true;
  return issuedAtSeconds * 1000 + PASSWORD_CHANGE_TOLERANCE_MS < lastPasswordChangeAt.getTime();
}

async function loadActiveTenantIdentity(session: SessionTokenPayload): Promise<LiveIdentity | null> {
  if (session.kind !== "tenant" || !session.tenantId) return null;
  const user = await db.user.findFirst({
    where: {
      id: session.sub,
      companyId: session.tenantId,
      status: "ACTIVE",
      deletedAt: null,
    },
    select: { role: true, name: true, email: true, lastPasswordChangeAt: true },
  });
  if (!user || sessionPredatesPasswordChange(session.iat, user.lastPasswordChangeAt)) return null;
  return { role: user.role, name: user.name, email: user.email };
}

async function loadActivePlatformIdentity(session: SessionTokenPayload): Promise<LiveIdentity | null> {
  if (session.kind !== "platform") return null;
  const user = await db.platformUser.findFirst({
    where: {
      id: session.sub,
      status: "ACTIVE",
      deletedAt: null,
    },
    select: { role: true, name: true, email: true, lastPasswordChangeAt: true },
  });
  if (!user || sessionPredatesPasswordChange(session.iat, user.lastPasswordChangeAt)) return null;
  return { role: user.role, name: user.name, email: user.email };
}

function refreshIdentity(session: SessionTokenPayload, identity: LiveIdentity): SessionTokenPayload {
  return {
    ...session,
    role: identity.role,
    name: identity.name,
    email: identity.email,
  };
}

async function isOperationalTenantSession(session: SessionTokenPayload): Promise<boolean> {
  if (session.kind !== "tenant") return true;
  if (!session.tenantId) return false;

  const tenant = await db.tenant.findUnique({
    where: { id: session.tenantId },
    select: {
      deletedAt: true,
      status: true,
      subscription: {
        select: {
          status: true,
          trialEndsAt: true,
          graceEndsAt: true,
          currentPeriodEnd: true,
        },
      },
    },
  });
  return Boolean(tenant && isTenantOperationalState(tenant));
}

export async function createSession(payload: SessionPayload): Promise<void> {
  const token = await sign(payload);
  const c = await cookies();
  c.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function destroySession(): Promise<void> {
  const c = await cookies();
  const token = c.get(COOKIE_NAME)?.value;
  const session = token ? await verify(token) : null;
  if (token && session?.kind === "platform") {
    // Revoking a push registration must not stop normal browser logout.
    await revokePlatformPushSession(token, session).catch(() => console.warn("[admin push] logout revocation unavailable"));
  }
  c.delete(COOKIE_NAME);
}

/** Normal application access: live identity + tenant subscription must be active. */
export async function getSession(): Promise<SessionTokenPayload | null> {
  const session = await readVerifiedCookie();
  if (!session) return null;

  if (session.kind === "platform") {
    const identity = await loadActivePlatformIdentity(session);
    return identity ? refreshIdentity(session, identity) : null;
  }

  const [identity, operational] = await Promise.all([
    loadActiveTenantIdentity(session),
    isOperationalTenantSession(session),
  ]);
  return identity && operational ? refreshIdentity(session, identity) : null;
}

/**
 * Billing/support recovery access. This bypasses subscription state only. A
 * suspended/deleted tenant user can never use a recovery session, and live
 * role changes are still applied immediately.
 */
export async function getSessionAllowInactive(): Promise<SessionTokenPayload | null> {
  const session = await readVerifiedCookie();
  if (!session) return null;

  if (session.kind === "platform") {
    const identity = await loadActivePlatformIdentity(session);
    return identity ? refreshIdentity(session, identity) : null;
  }

  const identity = await loadActiveTenantIdentity(session);
  return identity ? refreshIdentity(session, identity) : null;
}

export async function requireSession(): Promise<SessionTokenPayload> {
  const s = await getSession();
  if (!s) throw new Error("UNAUTHENTICATED");
  return s;
}

export async function requirePlatformRole(...roles: string[]): Promise<SessionTokenPayload> {
  const s = await requireSession();
  if (s.kind !== "platform") throw new Error("FORBIDDEN");
  if (roles.length > 0 && !roles.includes(s.role)) throw new Error("FORBIDDEN");
  return s;
}

export async function requireTenantSession(): Promise<SessionTokenPayload> {
  const s = await requireSession();
  if (s.kind !== "tenant" || !s.tenantId) throw new Error("FORBIDDEN");
  return s;
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
