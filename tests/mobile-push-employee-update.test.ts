import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  after: vi.fn(),
  findUser: vi.fn(),
  findSettings: vi.fn(),
  tokens: vi.fn(),
  send: vi.fn(),
  forget: vi.fn(),
}));
vi.mock("next/server", () => ({ after: h.after }));
vi.mock("@/lib/db", () => ({
  db: { user: { findFirst: h.findUser }, companySettings: { findUnique: h.findSettings } },
}));
vi.mock("@/lib/push/mobile-devices", () => ({
  mobilePushEnabled: () => process.env.MOBILE_PUSH_ENABLED === "true",
  mobileUpdateTokens: h.tokens,
  forgetMobilePushDevice: h.forget,
}));
vi.mock("@/lib/push/firebase-transport", () => ({ sendMobileUpdate: h.send }));

import { queueEmployeeMobileUpdate } from "@/lib/push/employee-updates";

const who = { companyId: "company-a", employeeId: "employee-a" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("MOBILE_PUSH_ENABLED", "true");
  vi.stubEnv("MOBILE_PUSH_FIREBASE_PROJECT_ID", "qa-project");
});
afterEach(() => vi.unstubAllEnvs());

it("does nothing when Firebase is not configured for this deployment", () => {
  vi.stubEnv("MOBILE_PUSH_FIREBASE_PROJECT_ID", "");
  queueEmployeeMobileUpdate(who);
  expect(h.after).not.toHaveBeenCalled();
  expect(h.findUser).not.toHaveBeenCalled();
});

it("dispatches after response with scoped tokens and removes only UNREGISTERED devices", async () => {
  const owner = { companyId: who.companyId, userId: "linked-user" };
  h.findUser.mockResolvedValue({ id: owner.userId });
  h.findSettings.mockResolvedValue({ defaultLanguage: "ar" });
  h.tokens.mockResolvedValue(["stale", "will-retry", "live"]);
  h.send.mockResolvedValueOnce("unregistered").mockResolvedValueOnce("retry").mockResolvedValueOnce("sent");
  queueEmployeeMobileUpdate(who);
  expect(h.send).not.toHaveBeenCalled();
  await h.after.mock.calls[0][0]();
  expect(h.findUser).toHaveBeenCalledWith({
    where: { ...who, role: "EMPLOYEE", status: "ACTIVE", deletedAt: null },
    select: { id: true },
  });
  expect(h.tokens).toHaveBeenCalledWith(owner, who.employeeId);
  expect(h.send).toHaveBeenCalledWith({ token: "live", language: "ar" });
  expect(h.forget).toHaveBeenCalledExactlyOnceWith(owner, "stale");
});

it("does not send with no active identity; unexpected failures do not escape the callback", async () => {
  h.findUser.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("unavailable"));
  queueEmployeeMobileUpdate(who);
  queueEmployeeMobileUpdate(who);
  await expect(h.after.mock.calls[0][0]()).resolves.toBeUndefined();
  await expect(h.after.mock.calls[1][0]()).resolves.toBeUndefined();
  expect(h.send).not.toHaveBeenCalled();
});
