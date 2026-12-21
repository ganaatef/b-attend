/**
 * Push notifications through Firebase Cloud Messaging (HTTP v1).
 *
 * Off unless FIREBASE_SERVICE_ACCOUNT holds the Firebase service-account JSON
 * (raw or base64). With it unset every call is a no-op, so the rest of the app
 * behaves exactly as before. Sending never throws: a failed push must not
 * break the action that caused it. Tokens Firebase reports as gone are removed.
 */

import { importPKCS8, SignJWT } from "jose";
import { after } from "next/server";
import { db } from "@/lib/db";

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

let cachedToken: { value: string; expiresAt: number } | null = null;

export function pushServiceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const parsed = JSON.parse(json) as ServiceAccount;
    return parsed.project_id && parsed.client_email && parsed.private_key ? parsed : null;
  } catch {
    return null;
  }
}

export function pushEnabled() {
  return pushServiceAccount() !== null;
}

async function accessToken(account: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const key = await importPKCS8(account.private_key, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!response.ok) throw new Error(`FCM token ${response.status}`);
  const body = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

type Locale = "ar" | "en";
/** Do not expose HR details on the lock screen or in the FCM payload. */
export function pushText(locale: Locale): { title: string; body: string } {
  return {
    title: "B-Attend",
    body: locale === "ar" ? "عندك تحديث جديد. افتح التطبيق للاطلاع عليه." : "Open the app to view a new update.",
  };
}

export function isUnregisteredFcmError(status: number, body: unknown): boolean {
  if (status !== 404 || !body || typeof body !== "object" || !("error" in body)) return false;
  const error = body.error;
  if (!error || typeof error !== "object" || !("details" in error) || !Array.isArray(error.details)) return false;
  return error.details.some((detail: unknown) => {
    if (!detail || typeof detail !== "object") return false;
    return ("@type" in detail && detail["@type"] === "type.googleapis.com/google.firebase.fcm.v1.FcmError")
      && ("errorCode" in detail && detail.errorCode === "UNREGISTERED");
  });
}

/**
 * Sends a generic push to phones registered by the specified tenant users.
 */
export async function sendPush(params: {
  companyId: string;
  userIds: string[];
}): Promise<{ sent: number; skipped: boolean }> {
  const account = pushServiceAccount();
  if (!account || params.userIds.length === 0) return { sent: 0, skipped: true };
  try {
    const devices = await db.pushDevice.findMany({ where: { companyId: params.companyId, userId: { in: params.userIds } } });
    if (devices.length === 0) return { sent: 0, skipped: false };
    const token = await accessToken(account);
    let sent = 0;
    for (const device of devices) {
      const text = pushText(device.locale === "en" ? "en" : "ar");
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({
          message: {
            token: device.token,
            notification: { title: text.title, body: text.body || undefined },
            data: { route: "updates" },
            android: { priority: "high", notification: { channel_id: "b_attend_updates" } },
          },
        }),
      });
      if (response.ok) {
        sent++;
      } else if (response.status === 404 && isUnregisteredFcmError(404, await response.json().catch(() => null))) {
        await db.pushDevice.deleteMany({ where: { id: device.id, companyId: params.companyId, userId: device.userId, token: device.token } });
      }
    }
    return { sent, skipped: false };
  } catch (error) {
    console.error("[push] send failed:", (error as Error).message);
    return { sent: 0, skipped: false };
  }
}

/** Push for rows just written to Notification (same users, event and link). */
export function pushNotificationRows(companyId: string, rows: Array<{ userId: string | null; eventType: string | null; title?: string | null; link?: string | null }>) {
  if (!pushEnabled()) return;
  const userIds = [...new Set(rows.flatMap((row) => row.userId && row.eventType ? [row.userId] : []))];
  if (userIds.length === 0) return;
  try {
    after(async () => { await sendPush({ companyId, userIds }); });
  } catch {
    // Outside a Next request scope, keep the in-app notification authoritative.
  }
}

type NotificationRow = { companyId: string; userId: string; eventType: string; title: string; body: string; link: string | null };

/** Writes in-app notifications and, when push is configured, sends them to the users' phones. */
export async function notifyUsers(rows: NotificationRow[]) {
  if (rows.length === 0) return;
  await db.notification.createMany({ data: rows.map((row) => ({ ...row, channel: "IN_APP" as const })) });
  const byCompany = new Map<string, NotificationRow[]>();
  for (const row of rows) byCompany.set(row.companyId, [...(byCompany.get(row.companyId) ?? []), row]);
  for (const [companyId, list] of byCompany) pushNotificationRows(companyId, list);
}
