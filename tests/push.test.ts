import { afterEach, describe, expect, it, vi } from "vitest";
import { pushEnabled, pushServiceAccount, pushText } from "@/lib/notifications/push";

vi.mock("@/lib/db", () => ({ db: {} }));

afterEach(() => vi.unstubAllEnvs());

describe("push notifications", () => {
  it("is off without a service account, and with a broken one", () => {
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "");
    expect(pushEnabled()).toBe(false);
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "not json");
    expect(pushServiceAccount()).toBeNull();
  });

  it("reads raw and base64 service-account JSON", () => {
    const json = JSON.stringify({ project_id: "p", client_email: "a@p.iam.gserviceaccount.com", private_key: "k" });
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", json);
    expect(pushServiceAccount()?.project_id).toBe("p");
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", Buffer.from(json).toString("base64"));
    expect(pushEnabled()).toBe(true);
  });

  it("uses the event's text in the phone's language; key-like titles are not shown as body", () => {
    expect(pushText("OVERTIME_APPROVED", "ar", "OVERTIME_APPROVED").title).toContain("الإضافي");
    expect(pushText("OVERTIME_APPROVED", "en", "OVERTIME_APPROVED")).toEqual({ title: "Your overtime was approved", body: "" });
    expect(pushText("OVERTIME_REQUESTED", "en", "Mona · منى").body).toBe("Mona · منى");
  });
});
