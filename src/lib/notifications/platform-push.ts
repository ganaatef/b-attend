import { after } from "next/server";
import { db } from "@/lib/db";
import type { PlatformRole } from "@prisma/client";
import { pushEnabled, sendPlatformFcm } from "./push";

export const PLATFORM_PUSH_ROLES = {
  LEAD: ["SUPER_ADMIN", "SALES_ADMIN"],
  PAYMENT: ["SUPER_ADMIN", "BILLING_ADMIN"],
  SUPPORT: ["SUPER_ADMIN", "SUPPORT_AGENT"],
} as const satisfies Record<string, readonly PlatformRole[]>;
export type PlatformPushEvent = keyof typeof PLATFORM_PUSH_ROLES;

/** The relevant live platform role only; employee push devices are never queried. */
export async function dispatchPlatformPush(event: PlatformPushEvent, now = new Date()) {
  if (!pushEnabled()) return;
  const devices = await db.platformPushDevice.findMany({
    where: {
      session: {
        revokedAt: null, expiresAt: { gt: now },
        platformUser: {
          status: "ACTIVE", deletedAt: null, forcePasswordChange: false,
          role: { in: [...PLATFORM_PUSH_ROLES[event]] },
        },
      },
    },
    select: { installationId: true, token: true, session: { select: {
      issuedAt: true, platformUser: { select: { lastPasswordChangeAt: true } },
    } } },
    take: 1000,
  });
  for (const device of devices) {
    const changed = device.session.platformUser.lastPasswordChangeAt;
    if (changed && device.session.issuedAt.getTime() + 2000 < changed.getTime()) continue;
    const result = await sendPlatformFcm(device.token);
    if (result === "gone") await db.platformPushDevice.deleteMany({
      where: { installationId: device.installationId, token: device.token },
    });
  }
}

/** Call only after the business record has committed. The dashboard remains authoritative. */
export function notifyPlatformAfterCommit(event: PlatformPushEvent): void {
  if (!pushEnabled()) return;
  try {
    after(async () => {
      try { await dispatchPlatformPush(event); }
      catch { console.warn("[admin push] dispatch unavailable"); }
    });
  } catch { /* outside the Next request scope; database changes remain authoritative */ }
}
