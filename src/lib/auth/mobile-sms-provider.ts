import "server-only";

function config() {
  const account = process.env.TWILIO_ACCOUNT_SID?.trim();
  const service = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  const key = process.env.TWILIO_VERIFY_KEY_SID?.trim();
  const secret = process.env.TWILIO_VERIFY_KEY_SECRET?.trim();
  if (
    process.env.MOBILE_PHONE_LOGIN_ENABLED !== "true" ||
    !/^AC[0-9a-f]{32}$/i.test(account ?? "") ||
    !/^VA[0-9a-f]{32}$/i.test(service ?? "") ||
    !/^SK[0-9a-f]{32}$/i.test(key ?? "") ||
    !secret ||
    !process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN ||
    !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32
  ) return null;
  return { account: account!, service: service!, key: key!, secret };
}

export function isMobilePhoneLoginEnabled() { return config() !== null; }

export class SmsProviderUnavailable extends Error {}

async function verifyApi(
  resource: "Verifications" | "VerificationCheck", values: Record<string, string>,
): Promise<{ sid?: string; to?: string; status?: string } | null> {
  const settings = config();
  if (!settings) throw new SmsProviderUnavailable();
  try {
    const result = await fetch(`https://verify.twilio.com/v2/Services/${settings.service}/${resource}`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${settings.key}:${settings.secret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(values),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if ([400, 404, 429].includes(result.status)) return null;
    if (!result.ok) throw new SmsProviderUnavailable();
    return await result.json();
  } catch {
    throw new SmsProviderUnavailable();
  }
}

export async function sendEmployeeCode(phone: string): Promise<string | null> {
  const result = await verifyApi("Verifications", { To: phone, Channel: "sms" });
  return result?.status === "pending" && result.to === phone && /^VE[0-9a-f]{32}$/i.test(result.sid ?? "")
    ? result.sid! : null;
}

export async function confirmEmployeeCode(sid: string, phone: string, code: string): Promise<boolean> {
  const result = await verifyApi("VerificationCheck", { VerificationSid: sid, Code: code });
  return result?.status === "approved" && result.to === phone && result.sid === sid;
}
