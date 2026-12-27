/**
 * Push notifications through Firebase Cloud Messaging (HTTP v1).
 *
 * Android is off unless FIREBASE_SERVICE_ACCOUNT holds the Firebase
 * service-account JSON (raw or base64). The iPhone (Home Screen) version uses
 * Web Push and needs no setup (web-push.ts). Sending never throws: a failed push must not
 * break the action that caused it. Tokens Firebase reports as gone are removed.
 */

import { importPKCS8, SignJWT } from "jose";
import { after } from "next/server";
import { db } from "@/lib/db";
import { sendWebPush } from "./web-push";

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
export type PushRow = { userId: string; eventType: string; title?: string | null };

/** Requests waiting for a manager: the notification title is the employee's name. */
const TO_DECIDE: Record<string, [ar: string, en: string]> = {
  LEAVE_REQUESTED: ["طلب إجازة", "Leave request"],
  MISSION_REQUESTED: ["طلب مأمورية", "Mission request"],
  ADVANCE_REQUESTED: ["طلب سلفة", "Advance request"],
  OVERTIME_REQUESTED: ["طلب وقت إضافي", "Overtime request"],
  OVERTIME_AWAITING_HR: ["طلب وقت إضافي في انتظار موافقتك النهائية", "Overtime waiting for your final approval"],
  CLOCK_OUT_REQUESTED: ["طلب تسجيل انصراف", "Clock-out request"],
  DEVICE_REQUESTED: ["طلب تسجيل هاتف جديد", "New phone for clocking in"],
  SHIFT_SWAP_TO_APPROVE: ["طلب تبديل وردية", "Shift swap request"],
};
const TOLD: Record<string, [ar: string, en: string]> = {
  LEAVE_APPROVED: ["تمت الموافقة على إجازتك", "Your leave was approved"],
  LEAVE_REJECTED: ["لم تتم الموافقة على إجازتك", "Your leave was not approved"],
  MISSION_APPROVED: ["تمت الموافقة على المأمورية", "Your mission was approved"],
  MISSION_REJECTED: ["لم تتم الموافقة على المأمورية", "Your mission was not approved"],
  OVERTIME_APPROVED: ["تم اعتماد الوقت الإضافي", "Your overtime was approved"],
  OVERTIME_REJECTED: ["لم يُعتمد الوقت الإضافي", "Your overtime was not approved"],
  CLOCK_FIX_APPROVED: ["تمت الموافقة على تعديل البصمة", "Your clock correction was approved"],
  CLOCK_FIX_REJECTED: ["لم تتم الموافقة على تعديل البصمة", "Your clock correction was not approved"],
  DEVICE_APPROVED: ["تمت الموافقة على هاتفك الجديد", "Your new phone was approved"],
  SHIFT_SWAP_ASKED: ["طلب تبديل وردية من زميل", "A colleague asked to swap a shift"],
  SHIFT_SWAP_ACCEPTED: ["وافق زميلك على تبديل الوردية", "Your colleague accepted the swap"],
  SHIFT_SWAP_DECLINED: ["اعتذر زميلك عن تبديل الوردية", "Your colleague declined the swap"],
  SHIFT_SWAP_APPROVED: ["تمت الموافقة على تبديل الوردية", "The shift swap was approved"],
  SHIFT_SWAP_REJECTED: ["لم تتم الموافقة على تبديل الوردية", "The shift swap was not approved"],
  TASK_ASSIGNED: ["لديك مهمة جديدة", "A new task for you"],
  TASK_DUE_SOON: ["اقترب موعد مهمة", "A task is due soon"],
  TASK_SUBMITTED: ["مهمة في انتظار مراجعتك", "A task is waiting for your review"],
  TASK_CHANGES_REQUESTED: ["مطلوب تعديل على مهمة", "Changes requested on a task"],
  TASK_APPROVED: ["تم اعتماد مهمتك", "Your task was approved"],
  TASK_COMMENTED: ["تعليق جديد على مهمة", "A new comment on a task"],
};

export function isManagerRequest(eventType: string) {
  return eventType in TO_DECIDE;
}

/**
 * What the phone shows. The kind of request and who asked, never amounts,
 * dates or reasons. Penalties, investigations, suspensions and advance
 * decisions stay generic: others may see the screen.
 */
export function pushText(locale: Locale, row?: Pick<PushRow, "eventType" | "title">): { title: string; body: string } {
  const pick = (pair: [string, string]) => pair[locale === "ar" ? 0 : 1];
  const request = row && TO_DECIDE[row.eventType];
  if (request) {
    const name = row.title && row.title !== row.eventType ? row.title.split(" · ")[0].trim().slice(0, 80) : "";
    const open = locale === "ar" ? "افتح التطبيق للموافقة أو الرفض" : "Open the app to approve or reject";
    return { title: pick(request), body: name ? (locale === "ar" ? `من ${name}. ${open}` : `From ${name}. ${open}`) : open };
  }
  const told = row && TOLD[row.eventType];
  if (told) return { title: pick(told), body: locale === "ar" ? "افتح التطبيق للتفاصيل" : "Open the app for details" };
  return {
    title: "TeamLano",
    body: locale === "ar" ? "لديك تحديث جديد. افتح التطبيق للاطلاع عليه." : "Open the app to view a new update.",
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

/** Deliberately allow no notification title, entity ID, personal detail or route. */
export function platformFcmPayload(token: string) {
  return { message: { token, data: { kind: "platform_update" }, android: { priority: "high", ttl: "3600s" } } };
}

/** A separate data-only notification for native platform admins. No tenant or personal details. */
export async function sendPlatformFcm(token: string): Promise<"sent" | "gone" | "failed"> {
  const account = pushServiceAccount();
  if (!account) return "failed";
  try {
    const bearer = await accessToken(account);
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
      body: JSON.stringify(platformFcmPayload(token)),
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return "sent";
    return isUnregisteredFcmError(response.status, await response.json().catch(() => null)) ? "gone" : "failed";
  } catch { return "failed"; }
}

/**
 * Sends each row to the phones its user registered in this company.
 */
export async function sendPush(params: {
  companyId: string;
  rows: PushRow[];
}): Promise<{ sent: number; skipped: boolean }> {
  const account = pushServiceAccount();
  if (params.rows.length === 0) return { sent: 0, skipped: true };
  try {
    const devices = await db.pushDevice.findMany({ where: { companyId: params.companyId, userId: { in: [...new Set(params.rows.map((row) => row.userId))] }, ...(account ? {} : { platform: "web" }) } });
    if (devices.length === 0) return { sent: 0, skipped: !account };
    let sent = 0;
    const iphones = devices.filter((d) => d.platform === "web");
    for (const { row, device } of params.rows.flatMap((row) => iphones.filter((d) => d.userId === row.userId).map((device) => ({ row, device })))) {
      const route = isManagerRequest(row.eventType) ? "inbox" : "updates";
      const result = await sendWebPush(device.token, { ...pushText(device.locale === "en" ? "en" : "ar", row), route }, 86_400).catch(() => "failed" as const);
      if (result === "sent") sent++;
      else if (result === "gone") await db.pushDevice.deleteMany({ where: { id: device.id, token: device.token } });
    }
    const phones = devices.filter((d) => d.platform !== "web");
    if (!account || phones.length === 0) return { sent, skipped: false };
    const token = await accessToken(account);
    const gone = new Set<string>();
    for (const { row, device } of params.rows.flatMap((row) => phones.filter((d) => d.userId === row.userId).map((device) => ({ row, device })))) {
      if (gone.has(device.id)) continue;
      const text = pushText(device.locale === "en" ? "en" : "ar", row);
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({
          message: {
            token: device.token,
            notification: { title: text.title, body: text.body || undefined },
            data: { route: isManagerRequest(row.eventType) ? "inbox" : "updates" },
            // PRIVATE: hidden on a lock screen set to hide sensitive content.
            // An app older than 1.0.20 has no such channel and uses its default one.
            android: { priority: "high", notification: { channel_id: "b_attend_requests", visibility: "PRIVATE" } },
          },
        }),
      });
      if (response.ok) {
        sent++;
      } else if (response.status === 404 && isUnregisteredFcmError(404, await response.json().catch(() => null))) {
        gone.add(device.id);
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
  // The same news twice for one person is one notification.
  const wanted = [...new Map(rows.flatMap((row) => row.userId && row.eventType ? [{ userId: row.userId, eventType: row.eventType, title: row.title ?? null }] : []).map((row) => [`${row.userId}|${row.eventType}|${row.title}`, row])).values()];
  if (wanted.length === 0) return;
  try {
    after(async () => { await sendPush({ companyId, rows: wanted }); });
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
