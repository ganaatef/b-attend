import { beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { proxy } from "@/proxy";

const SECRET = "proxy-rate-limit-test-secret-1234567890";
const sign = (sub: string, mobile = false, secret = SECRET, extra = {}) => {
  const jwt = new SignJWT({ sub, kind: "tenant", role: "EMPLOYEE", tenantId: "t", ...extra }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h");
  return (mobile ? jwt.setAudience("battend-staff-mobile") : jwt).sign(new TextEncoder().encode(secret));
};
const send = async (ip: string, path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  (await proxy(new NextRequest(`http://localhost${path}`, { method: init.method ?? "GET", headers: { "x-forwarded-for": ip, ...init.headers } }))).status;

beforeAll(() => { vi.stubEnv("SESSION_SECRET", SECRET); });

describe("rate limits behind one shared address", () => {
  it("a thousand employees on the company Wi-Fi all get through", async () => {
    const answers = await Promise.all(Array.from({ length: 1000 }, async (_, i) => send("41.1.1.1", "/api/mobile/dashboard", { headers: { authorization: `Bearer ${await sign(`e${i}`, true)}` } })));
    expect(answers.filter((status) => status !== 200)).toEqual([]);
  });
  it("one person is still limited, and a forged token counts against the address", async () => {
    const mine = { authorization: `Bearer ${await sign("greedy", true)}` };
    const answers: number[] = [];
    for (let i = 0; i < 121; i++) answers.push(await send("41.1.1.2", "/api/mobile/dashboard", { headers: mine }));
    expect([answers[119], answers[120]]).toEqual([200, 429]);
    let blocked = 0;
    for (let i = 0; i < 70; i++) if (await send("41.1.1.3", "/api/mobile/dashboard", { headers: { authorization: `Bearer ${await sign(`f${i}`, true, "another-secret-another-secret-1234")}` } }) === 429) blocked++;
    expect(blocked).toBe(10);
  });
  it("password attempts on the website stay at ten a minute, signed in or not; opening the page is free", async () => {
    const cookie = `battend_session=${await sign("someone")}`;
    for (let i = 0; i < 20; i++) expect(await send("41.1.1.4", "/login")).toBe(200);
    const answers: number[] = [];
    for (let i = 0; i < 11; i++) answers.push(await send("41.1.1.4", "/login", { method: "POST", headers: { cookie } }));
    expect([answers[9], answers[10]]).toEqual([200, 429]);
  });
});
