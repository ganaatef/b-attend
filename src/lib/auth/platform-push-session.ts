import { createHash } from "node:crypto";
import { db } from "@/lib/db";

type Session = { sub: string; kind: string; iat: number; exp: number };

/** Store a one-way session fingerprint, never the signed browser cookie. */
export function platformPushSessionData(token: string, session: Session) {
  return {
    id: createHash("sha256").update(token).digest("hex"),
    platformUserId: session.sub,
    issuedAt: new Date(session.iat * 1000),
    expiresAt: new Date(session.exp * 1000),
  };
}

/** Tombstone even if registration is concurrently starting. */
export async function revokePlatformPushSession(token: string, session: Session) {
  if (session.kind !== "platform" || session.exp * 1000 <= Date.now()) return;
  const data = platformPushSessionData(token, session);
  await db.platformPushSession.upsert({
    where: { id: data.id },
    create: { ...data, revokedAt: new Date() },
    update: { revokedAt: new Date() },
  });
}
