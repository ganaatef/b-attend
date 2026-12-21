/**
 * Push notifications through Firebase Cloud Messaging (HTTP v1).
 *
 * Off unless FIREBASE_SERVICE_ACCOUNT holds the Firebase service-account JSON
 * (raw or base64). With it unset every call is a no-op, so the rest of the app
 * behaves exactly as before. Sending never throws: a failed push must not
 * break the action that caused it. Tokens Firebase reports as gone are removed.
 */

import { importPKCS8, SignJWT } from "jose";
import { db } from "@/lib/db";
import arMessages from "../../../messages/ar.json";
import enMessages from "../../../messages/en.json";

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
const MESSAGES: Record<Locale, Record<string, string>> = {
  ar: (arMessages as { notifications: Record<string, string> }).notifications,
  en: (enMessages as { notifications: Record<string, string> }).notifications,
};

/** Push text for an in-app notification event, in the phone's language. */
export function pushText(eventType: string, locale: Locale, title?: string | null): { title: string; body: string } {
  const messages = MESSAGES[locale] ?? MESSAGES.ar;
  const heading = messages[eventType] ?? title ?? messages.GENERIC ?? "B-Attend";
  // Event titles stored as keys (e.g. OVERTIME_APPROVED) are not shown as body text.
  const body = title && title !== eventType && !/^[A-Z_]+$/.test(title) ? title : "";
  return { title: heading, body };
}

/**
 * Sends a push to every registered phone of these users. Fire and forget:
 * callers do not await delivery.
 */
export async function sendPush(params: {
  companyId: string;
  userIds: string[];
  eventType: string;
  title?: string | null;
  link?: string | null;
}): Promise<{ sent: number; skipped: boolean }> {
  const account = pushServiceAccount();
  if (!account || params.userIds.length === 0) return { sent: 0, skipped: true };
  try {
    const devices = await db.pushDevice.findMany({ where: { companyId: params.companyId, userId: { in: params.userIds } } });
    if (devices.length === 0) return { sent: 0, skipped: false };
    const token = await accessToken(account);
    let sent = 0;
    for (const device of devices) {
      const text = pushText(params.eventType, device.locale === "en" ? "en" : "ar", params.title);
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({
          message: {
            token: device.token,
            notification: { title: text.title, body: text.body || undefined },
            data: { eventType: params.eventType, link: params.link ?? "" },
            android: { priority: "high", notification: { channel_id: "b_attend_updates" } },
          },
        }),
      });
      if (response.ok) {
        sent++;
      } else if (response.status === 404 || response.status === 400) {
        // UNREGISTERED / INVALID_ARGUMENT: the app was removed or the token is stale.
        await db.pushDevice.deleteMany({ where: { id: device.id } });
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
  const groups = new Map<string, { eventType: string; title: string | null; link: string | null; userIds: string[] }>();
  for (const row of rows) {
    if (!row.userId || !row.eventType) continue;
    const key = `${row.eventType}|${row.title ?? ""}|${row.link ?? ""}`;
    const group = groups.get(key) ?? { eventType: row.eventType, title: row.title ?? null, link: row.link ?? null, userIds: [] };
    group.userIds.push(row.userId);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    void sendPush({ companyId, userIds: group.userIds, eventType: group.eventType, title: group.title, link: group.link });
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
