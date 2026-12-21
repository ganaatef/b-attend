import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  delete: vi.fn(),
  find: vi.fn(),
  active: vi.fn(),
}));
vi.mock("@/lib/auth/mobile", () => ({ requireMobileEmployee: h.auth }));
vi.mock("@/lib/auth/tenant", () => ({ requireActiveSubscription: h.active }));
vi.mock("@/lib/db", () => ({
  db: { mobilePushDevice: { updateMany: h.update, create: h.create, deleteMany: h.delete, findMany: h.find } },
}));

import { DELETE, PUT } from "@/app/api/mobile/push/devices/route";
import { mobileUpdateTokens } from "@/lib/push/mobile-devices";
import { sendMobileUpdate } from "@/lib/push/firebase-transport";

const token = "example-not-a-real-device-token";
const owner = { companyId: "test-company", userId: "test-user" };
function request(body: unknown) {
  return new Request("http://local.invalid/api/mobile/push/devices", {
    method: "PUT",
    body: JSON.stringify(body),
  }) as NextRequest;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("MOBILE_PUSH_ENABLED", "true");
  vi.stubEnv("MOBILE_PUSH_FIREBASE_PROJECT_ID", "test-project");
  h.auth.mockResolvedValue({ user: { id: owner.userId, companyId: owner.companyId }, employee: { companyId: owner.companyId } });
});
afterEach(() => vi.unstubAllEnvs());

describe("employee mobile push registration", () => {
  it("does not register or contact FCM when unset", async () => {
    vi.stubEnv("MOBILE_PUSH_ENABLED", "");
    const getAccessToken = vi.fn();
    expect((await PUT(request({ token }))).status).toBe(404);
    expect(await sendMobileUpdate({ token, language: "en", getAccessToken })).toBe("disabled");
    expect(h.auth).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it("refuses unauthenticated and caller-specified ownership", async () => {
    h.auth.mockResolvedValueOnce(null);
    expect((await PUT(request({ token }))).status).toBe(401);
    expect((await PUT(request({ token, companyId: "other-company" }))).status).toBe(400);
    expect(h.update).not.toHaveBeenCalled();
  });

  it("refreshes an existing token without duplicating it", async () => {
    h.update.mockResolvedValue({ count: 1 });
    expect((await PUT(request({ token }))).status).toBe(200);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("does not transfer a token belonging to another account", async () => {
    h.update.mockResolvedValue({ count: 0 });
    h.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002", clientVersion: "test",
    }));
    expect((await PUT(request({ token }))).status).toBe(409);
    expect(h.update).toHaveBeenLastCalledWith({ where: { ...owner, token }, data: { refreshedAt: expect.any(Date) } });
  });

  it("removes only the caller's token and still allows cleanup while disabled", async () => {
    vi.stubEnv("MOBILE_PUSH_ENABLED", "");
    expect((await DELETE(request({ token }))).status).toBe(200);
    expect(h.delete).toHaveBeenCalledWith({ where: { ...owner, token } });
  });

  it("never selects push devices for an ineligible tenant", async () => {
    h.active.mockResolvedValue(false);
    expect(await mobileUpdateTokens(owner)).toEqual([]);
    expect(h.find).not.toHaveBeenCalled();
  });
});

describe("Firebase HTTP v1 redacted delivery", () => {
  const getAccessToken = async () => "fake-access-token";
  it("sends only a generic bilingual notification and Updates route", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}"));
    expect(await sendMobileUpdate({ token, language: "ar", getAccessToken, fetchImpl })).toBe("sent");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://fcm.googleapis.com/v1/projects/test-project/messages:send");
    expect(JSON.parse(String(init?.body))).toEqual({
      message: {
        token,
        notification: { title: "B-Attend", body: "عندك تحديث جديد. افتح التطبيق للاطلاع عليه." },
        data: { route: "updates" },
        android: { ttl: "3600s" },
      },
    });
  });

  it("only invalidates a token on the typed Firebase UNREGISTERED error", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 404 }))
      .mockResolvedValueOnce(Response.json({ error: { details: [{
        "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED",
      }] } }, { status: 404 }));
    const input = { token, language: "en" as const, getAccessToken, fetchImpl };
    expect(await sendMobileUpdate(input)).toBe("failed");
    expect(await sendMobileUpdate(input)).toBe("unregistered");
  });
});
