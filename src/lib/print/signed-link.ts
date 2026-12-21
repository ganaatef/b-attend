/**
 * Short-lived signed links for printable documents (an employee's payslip
 * opened from the staff app in the phone's browser, where they have no web
 * session). HMAC over kind + id + expiry with SESSION_SECRET.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const TTL_MS = 10 * 60_000;

function sign(kind: string, id: string, exp: number) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required for signed print links");
  return createHmac("sha256", secret).update(`b-attend:print:v1|${kind}|${id}|${exp}`).digest("base64url");
}

export function signedPrintToken(kind: string, id: string, now = Date.now()): string {
  const exp = now + TTL_MS;
  return `${exp}.${sign(kind, id, exp)}`;
}

export function verifyPrintToken(kind: string, id: string, token: string | null | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [expText, sig] = token.split(".");
  const exp = Number(expText);
  if (!Number.isFinite(exp) || exp < now || !sig) return false;
  const expected = Buffer.from(sign(kind, id, exp));
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
