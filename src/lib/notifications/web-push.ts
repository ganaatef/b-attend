import { canonicalAppUrl } from "@/lib/app-url";
/**
 * Web Push for the iPhone (Home Screen) version: RFC 8291 encryption and
 * RFC 8292 (VAPID) signing with Node's own crypto. The key pair is derived
 * from SESSION_SECRET, so there is nothing else to configure; if that secret
 * changes, phones subscribe again the next time the app opens.
 */
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

export type WebSubscription = { endpoint: string; p256dh: string; auth: string };

/** Only the browsers' own push services: the address comes from the phone. */
const HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

export function parseWebSubscription(token: string): WebSubscription | null {
  try {
    const { endpoint, p256dh, auth } = JSON.parse(token) as WebSubscription;
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.port || url.username || !HOSTS.some((host) => host.test(url.hostname))) return null;
    const key = Buffer.from(p256dh, "base64url");
    if (key.length !== 65 || key[0] !== 4 || Buffer.from(auth, "base64url").length !== 16) return null;
    return { endpoint, p256dh, auth };
  } catch {
    return null;
  }
}

let cached: { secret: string; publicKey: Buffer; privateKey: Buffer } | null = null;

export function vapidKeys() {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) return null;
  if (cached?.secret === secret) return cached;
  for (let attempt = 0; attempt < 8; attempt++) {
    const privateKey = Buffer.from(hkdfSync("sha256", secret, "teamlano-web-push", `vapid-p256-${attempt}`, 32));
    try {
      const curve = createECDH("prime256v1");
      curve.setPrivateKey(privateKey); // Refuses the few values outside the curve's range.
      return (cached = { secret, publicKey: curve.getPublicKey(), privateKey });
    } catch {
      continue;
    }
  }
  return null;
}

/** What the browser needs to subscribe. */
export function webPushPublicKey() {
  return vapidKeys()?.publicKey.toString("base64url") ?? null;
}

/** aes128gcm body for one subscription. `own`: fixed values, for the RFC's test vector. */
export function encryptWebPush(subscription: WebSubscription, payload: string, own?: { privateKey: Buffer; salt: Buffer }): Buffer {
  const theirs = Buffer.from(subscription.p256dh, "base64url");
  const curve = createECDH("prime256v1");
  if (own) curve.setPrivateKey(own.privateKey); else curve.generateKeys();
  const mine = curve.getPublicKey();
  const salt = own?.salt ?? randomBytes(16);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), theirs, mine]);
  const ikm = Buffer.from(hkdfSync("sha256", curve.computeSecret(theirs), Buffer.from(subscription.auth, "base64url"), info, 32));
  const key = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
  const cipher = createCipheriv("aes-128-gcm", key, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, body]);
}

function authorization(endpoint: string, now: number) {
  const keys = vapidKeys();
  if (!keys) throw new Error("SESSION_SECRET is missing");
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const appUrl = canonicalAppUrl("https://b-attend.vercel.app");
  const contact = appUrl.startsWith("https://") ? appUrl : "https://b-attend.vercel.app";
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  const x = keys.publicKey.subarray(1, 33).toString("base64url");
  const y = keys.publicKey.subarray(33).toString("base64url");
  const key = createPrivateKey({ key: { kty: "EC", crv: "P-256", x, y, d: keys.privateKey.toString("base64url") }, format: "jwk" });
  const signature = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `vapid t=${unsigned}.${signature}, k=${keys.publicKey.toString("base64url")}`;
}

/** "gone": the phone removed the app or turned notifications off. */
export async function sendWebPush(token: string, payload: unknown, ttlSeconds: number, now = Date.now()): Promise<"sent" | "gone" | "failed"> {
  const subscription = parseWebSubscription(token);
  if (!subscription) return "gone";
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: { authorization: authorization(subscription.endpoint, now), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: String(ttlSeconds), urgency: "high" },
    body: new Uint8Array(encryptWebPush(subscription, JSON.stringify(payload))),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return "sent";
  if (response.status === 404 || response.status === 410) return "gone";
  console.error("[web-push]", response.status, (await response.text().catch(() => "")).slice(0, 200));
  return "failed";
}
