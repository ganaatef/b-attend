import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { platformPushSessionData } from "@/lib/auth/platform-push-session";
import { pushEnabled } from "@/lib/notifications/push";

const Registration = z.object({
  installationId: z.string().uuid(),
  token: z.string().min(20).max(4096),
  locale: z.enum(["ar", "en"]),
}).strict();
const Removal = z.object({ installationId: z.string().uuid() }).strict();
function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function authenticate(req: NextRequest) {
  // Cookie-based request; native client must send same-origin plus non-simple header.
  // Cross-origin HTML forms cannot produce the required headers.
  if (req.headers.get("origin") !== req.nextUrl.origin ||
      req.headers.get("x-teamlano-admin") !== "native-v1" ||
      !req.headers.get("content-type")?.startsWith("application/json")) return null;
  const session = await getSession();
  if (!session || session.kind !== "platform" || session.demo) return null;
  const token = (await cookies()).get("battend_session")?.value;
  if (!token) return null;
  const active = await db.platformUser.findFirst({
    where: { id: session.sub, status: "ACTIVE", deletedAt: null, forcePasswordChange: false }, select: { id: true },
  });
  if (!active) return null;
  return platformPushSessionData(token, session);
}

export async function POST(req: NextRequest) {
  const session = await authenticate(req);
  if (!session) return json({ error: "UNAUTHORIZED" }, 401);
  if (!pushEnabled()) return json({ error: "PUSH_NOT_CONFIGURED" }, 503);
  const parsed = Registration.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "INVALID_REQUEST" }, 400);
  try {
    const accepted = await db.$transaction(async tx => {
      // Actual update acquires row lock, serializing registration with logout tombstone.
      const dbSession = await tx.platformPushSession.upsert({
        where: { id: session.id }, create: session, update: { expiresAt: session.expiresAt },
      });
      if (dbSession.revokedAt || dbSession.expiresAt <= new Date()) return false;
      const data = { token: parsed.data.token, sessionId: session.id, locale: parsed.data.locale, lastSeenAt: new Date() };
      await tx.platformPushDevice.upsert({
        where: { installationId: parsed.data.installationId },
        create: { ...data, installationId: parsed.data.installationId }, update: data,
      });
      return true;
    });
    return accepted ? json({ ok: true, expiresAt: session.expiresAt.toISOString() }) : json({ error: "SESSION_REVOKED" }, 401);
  } catch {
    return json({ error: "PUSH_REGISTRATION_FAILED" }, 409);
  }
}

export async function DELETE(req: NextRequest) {
  const session = await authenticate(req);
  if (!session) return json({ error: "UNAUTHORIZED" }, 401);
  const parsed = Removal.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "INVALID_REQUEST" }, 400);
  await db.platformPushDevice.deleteMany({ where: { installationId: parsed.data.installationId, sessionId: session.id } });
  return json({ ok: true });
}
