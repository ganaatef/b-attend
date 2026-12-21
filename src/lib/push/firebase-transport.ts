import { mobilePushEnabled } from "./mobile-devices";

export type FirebaseDelivery = "disabled" | "sent" | "unregistered" | "retry" | "failed";
export type PushLanguage = "ar" | "en";

/** Supplied by the deployment's established Google OAuth client with firebase.messaging scope. */
export type AccessTokenProvider = () => Promise<string | null>;

/** Startup wiring is deliberately absent until a dedicated Firebase test project is approved. */
export async function sendMobileUpdate(input: {
  token: string;
  language: PushLanguage;
  getAccessToken?: AccessTokenProvider;
  fetchImpl?: typeof fetch;
}): Promise<FirebaseDelivery> {
  if (!mobilePushEnabled()) return "disabled";
  const project = process.env.MOBILE_PUSH_FIREBASE_PROJECT_ID?.trim();
  if (!project || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) return "disabled";
  try {
    const getAccessToken = input.getAccessToken ?? (await import("./firebase-adc")).firebaseAccessToken;
    const authorization = await getAccessToken();
    if (!authorization) return "failed";
    const response = await (input.fetchImpl ?? fetch)(
      `https://fcm.googleapis.com/v1/projects/${project}/messages:send`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${authorization}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify({
          message: {
            token: input.token,
            notification: input.language === "ar"
              ? { title: "B-Attend", body: "عندك تحديث جديد. افتح التطبيق للاطلاع عليه." }
              : { title: "B-Attend", body: "Open the app to view a new update." },
            data: { route: "updates" },
            android: { ttl: "3600s" },
          },
        }),
      },
    );
    if (response.ok) return "sent";
    if (response.status === 429 || response.status >= 500) return "retry";
    if (response.status === 404) {
      // Invalid project/configuration also returns 404. Only the typed FCM
      // UNREGISTERED error means the caller may discard the device token.
      const body = await response.json().catch(() => null);
      if (Array.isArray(body?.error?.details) && body.error.details.some(
        (detail: { "@type"?: string; errorCode?: string } | null) =>
          detail?.["@type"] === "type.googleapis.com/google.firebase.fcm.v1.FcmError" &&
          detail.errorCode === "UNREGISTERED",
      )) return "unregistered";
    }
    return "failed";
  } catch {
    // Do not log credentials, device tokens, request or upstream error output.
    return "retry";
  }
}
