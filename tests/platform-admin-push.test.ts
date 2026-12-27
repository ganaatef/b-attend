import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({
  session: vi.fn(), cookie: vi.fn(), findUser: vi.fn(), findDevices: vi.fn(),
  upsertSession: vi.fn(), upsertDevice: vi.fn(), deleteDevices: vi.fn(), send: vi.fn(), enabled: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookie }) }));
vi.mock("next/server", async importOriginal => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/db", () => {
  const db = { platformUser: { findFirst: mocks.findUser }, platformPushSession: { upsert: mocks.upsertSession },
    platformPushDevice: { upsert: mocks.upsertDevice, findMany: mocks.findDevices, deleteMany: mocks.deleteDevices },
    $transaction: (fn: any) => fn(db) };
  return { db };
});
vi.mock("@/lib/notifications/push", () => ({ pushEnabled: mocks.enabled, sendPlatformFcm: mocks.send }));
import { POST, DELETE } from "@/app/api/platform-admin/push/route";
import { dispatchPlatformPush, PLATFORM_PUSH_ROLES } from "@/lib/notifications/platform-push";
import { platformPushSessionData, revokePlatformPushSession } from "@/lib/auth/platform-push-session";
const now = Date.now();
const session = { sub: "admin-a", kind: "platform", iat: Math.floor(now/1000), exp: Math.floor(now/1000)+3600, role: "SUPER_ADMIN" };
const payload = { installationId: "a2240a66-1a5f-491e-a0ee-0fce9ed15512", token: "synthetic-test-push-token-only", locale: "ar" };
const req = (method: string, origin = "https://teamlano.com", body: unknown = payload) => new NextRequest("https://teamlano.com/api/platform-admin/push", {
  method, body: JSON.stringify(body), headers: { origin, "x-teamlano-admin": "native-v1", "content-type": "application/json" },
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue(session); mocks.cookie.mockReturnValue({ value: "synthetic-test-cookie" });
  mocks.findUser.mockResolvedValue({ id: session.sub }); mocks.enabled.mockReturnValue(true);
  mocks.upsertSession.mockResolvedValue({ revokedAt: null, expiresAt: new Date(now+3600000) });
  mocks.findDevices.mockResolvedValue([]); mocks.send.mockResolvedValue("sent");
});
describe("platform native push registration", () => {
  it("requires same-origin native JSON and an active platform identity; never accepts tenant session", async () => {
    expect((await POST(req("POST", "https://evil.invalid"))).status).toBe(401);
    mocks.session.mockResolvedValueOnce({ ...session, kind: "tenant" });
    expect((await POST(req("POST"))).status).toBe(401);
    mocks.findUser.mockResolvedValueOnce(null);
    expect((await POST(req("POST"))).status).toBe(401);
    expect(mocks.upsertDevice).not.toHaveBeenCalled();
  });
  it("rejects unconfigured, malformed and logged-out sessions", async () => {
    mocks.enabled.mockReturnValueOnce(false);
    expect((await POST(req("POST"))).status).toBe(503);
    expect((await POST(req("POST",undefined,{...payload, userId:"different"}))).status).toBe(400);
    mocks.upsertSession.mockResolvedValueOnce({ revokedAt: new Date(), expiresAt: new Date(now+3600000) });
    expect((await POST(req("POST"))).status).toBe(401);
    expect(mocks.upsertDevice).not.toHaveBeenCalled();
  });
  it("binds device to server session fingerprint and logout tombstone", async () => {
    expect((await POST(req("POST"))).status).toBe(200);
    const data = platformPushSessionData("synthetic-test-cookie", session);
    expect(data.id).toMatch(/^[a-f0-9]{64}$/);
    expect(mocks.upsertDevice).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ sessionId: data.id, installationId: payload.installationId }),
    }));
    await revokePlatformPushSession("synthetic-test-cookie", session);
    expect(mocks.upsertSession).toHaveBeenLastCalledWith(expect.objectContaining({ where: {id:data.id}, update: {revokedAt:expect.any(Date)} }));
    expect((await DELETE(req("DELETE",undefined,{installationId:payload.installationId}))).status).toBe(200);
    expect(mocks.deleteDevices).toHaveBeenCalledWith({where:{installationId:payload.installationId,sessionId:data.id}});
  });
});
describe("platform event recipients", () => {
  it("selects relevant active platform roles only, with password-change and expiry guards", async () => {
    expect(PLATFORM_PUSH_ROLES).toEqual({
      LEAD: ["SUPER_ADMIN","SALES_ADMIN"], PAYMENT:["SUPER_ADMIN","BILLING_ADMIN"], SUPPORT:["SUPER_ADMIN","SUPPORT_AGENT"],
    });
    mocks.findDevices.mockResolvedValue([
      {installationId:"stale",token:"stale-token",session:{issuedAt:new Date(now-100000),platformUser:{lastPasswordChangeAt:new Date(now)}}},
      {installationId:"valid",token:"valid-token",session:{issuedAt:new Date(now),platformUser:{lastPasswordChangeAt:null}}},
    ]);
    mocks.send.mockResolvedValueOnce("gone");
    await dispatchPlatformPush("PAYMENT", new Date(now));
    expect(mocks.findDevices).toHaveBeenCalledWith(expect.objectContaining({where:{session:{
      revokedAt:null,expiresAt:{gt:new Date(now)},platformUser:{status:"ACTIVE",deletedAt:null,forcePasswordChange:false,role:{in:["SUPER_ADMIN","BILLING_ADMIN"]}}
    }}}));
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send).toHaveBeenCalledWith("valid-token");
    expect(mocks.deleteDevices).toHaveBeenCalledWith({where:{installationId:"valid",token:"valid-token"}});
  });
});
