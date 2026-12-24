import { afterEach, describe, expect, it, vi } from "vitest";
import { isUnregisteredFcmError, pushEnabled, pushNotificationRows, pushServiceAccount, pushText } from "@/lib/notifications/push";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/db", () => ({ db: {} }));

afterEach(() => { vi.unstubAllEnvs(); after.mockReset(); });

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

  it("says who asked for what, without amounts or reasons", () => {
    expect(pushText("ar", { eventType: "LEAVE_REQUESTED", title: "أحمد علي" })).toEqual({ title: "طلب إجازة", body: "من أحمد علي. افتح التطبيق للموافقة أو الرفض" });
    expect(pushText("ar", { eventType: "CLOCK_OUT_REQUESTED", title: "أحمد علي · Ahmed Ali" }).body).toContain("من أحمد علي.");
    expect(pushText("en", { eventType: "SHIFT_SWAP_TO_APPROVE", title: "SHIFT_SWAP_TO_APPROVE" })).toEqual({ title: "Shift swap request", body: "Open the app to approve or reject" });
    expect(pushText("ar", { eventType: "LEAVE_APPROVED", title: "LEAVE_APPROVED" }).title).toBe("تمت الموافقة على إجازتك");
  });

  it("keeps penalties, investigations and pay generic on the lock screen", () => {
    for (const eventType of ["PENALTY_APPROVED", "PENALTY_STATEMENT_ASKED", "INVESTIGATION_OPENED", "EMPLOYEE_SUSPENDED", "ADVANCE_APPROVED", "ADVANCE_REJECTED", "DEVICE_MISUSE", "GENERIC"]) {
      expect(pushText("ar", { eventType, title: "أحمد" }).title, eventType).toBe("TeamLano");
      expect(pushText("ar", { eventType, title: "أحمد" }).body).not.toContain("أحمد");
    }
  });

  it("falls back to generic copy in the phone's language", () => {
    expect(pushText("ar")).toEqual({ title: "TeamLano", body: "لديك تحديث جديد. افتح التطبيق للاطلاع عليه." });
    expect(pushText("en")).toEqual({ title: "TeamLano", body: "Open the app to view a new update." });
  });

  it("only prunes on a typed UNREGISTERED error, not invalid requests or a missing project", () => {
    const error = { error: { details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" }] } };
    expect(isUnregisteredFcmError(404, error)).toBe(true);
    expect(isUnregisteredFcmError(400, error)).toBe(false);
    expect(isUnregisteredFcmError(404, { error: { status: "NOT_FOUND" } })).toBe(false);
    expect(isUnregisteredFcmError(404, null)).toBe(false);
  });

  it("schedules via the Next request lifecycle, also without Firebase (iPhones need none)", () => {
    const rows = [{ userId: "qa-user", eventType: "OVERTIME_APPROVED" }];
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", "");
    pushNotificationRows("qa-company", rows);
    expect(after).toHaveBeenCalledOnce();
    after.mockReset();
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT", JSON.stringify({ project_id: "p", client_email: "a@example.com", private_key: "placeholder" }));
    pushNotificationRows("qa-company", rows);
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.any(Function));
  });
});
