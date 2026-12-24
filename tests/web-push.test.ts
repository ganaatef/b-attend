import { createPublicKey, verify } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { encryptWebPush, parseWebSubscription, sendWebPush, webPushPublicKey } from "@/lib/notifications/web-push";

const p256dh = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const auth = "BTBZMqHH6r4Tts7J_aSIgg";
const token = (endpoint: string) => JSON.stringify({ endpoint, p256dh, auth });

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("web push (iPhone Home Screen version)", () => {
  it("encrypts exactly as the example in RFC 8291", () => {
    const body = encryptWebPush({ endpoint: "https://web.push.apple.com/x", p256dh, auth }, "When I grow up, I want to be a watermelon", {
      privateKey: Buffer.from("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", "base64url"),
      salt: Buffer.from("DGv6ra1nlYgDCS1FRnbzlw", "base64url"),
    });
    expect(body.toString("base64url")).toBe("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
  });

  it("only sends to the browsers' push services", () => {
    expect(parseWebSubscription(token("https://web.push.apple.com/abc"))).not.toBeNull();
    expect(parseWebSubscription(token("https://fcm.googleapis.com/fcm/send/abc"))).not.toBeNull();
    for (const bad of ["http://web.push.apple.com/a", "https://evil.example/a", "https://push.apple.com.evil.example/a", "https://169.254.169.254/", "https://web.push.apple.com:8443/a", "https://u:p@web.push.apple.com/a"]) {
      expect(parseWebSubscription(token(bad)), bad).toBeNull();
    }
    expect(parseWebSubscription("not json")).toBeNull();
  });

  it("signs for the push service with a key that stays the same", async () => {
    vi.stubEnv("SESSION_SECRET", "x".repeat(40));
    const key = webPushPublicKey()!;
    vi.stubEnv("SESSION_SECRET", "y".repeat(40));
    expect(webPushPublicKey()).not.toBe(key);
    vi.stubEnv("SESSION_SECRET", "x".repeat(40));
    expect(webPushPublicKey()).toBe(key);

    const fetchMock = vi.fn(async (..._args: [string, RequestInit]) => new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendWebPush(token("https://web.push.apple.com/abc"), { at: 1 }, 60)).toBe("sent");
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    const [, jwt, k] = /^vapid t=(.+), k=(.+)$/.exec(headers.authorization)!;
    expect(k).toBe(key);
    const [head, claims, signature] = jwt.split(".");
    expect(JSON.parse(Buffer.from(claims, "base64url").toString()).aud).toBe("https://web.push.apple.com");
    const raw = Buffer.from(k, "base64url");
    const publicKey = createPublicKey({ key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") }, format: "jwk" });
    expect(verify("sha256", Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))).toBe(true);
    fetchMock.mockResolvedValue(new Response(null, { status: 410 }));
    expect(await sendWebPush(token("https://web.push.apple.com/abc"), {}, 60)).toBe("gone");
  });
});
