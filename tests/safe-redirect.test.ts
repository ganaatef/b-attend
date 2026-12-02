import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { sessionPredatesPasswordChange } from "@/lib/auth/session";

describe("safeRedirectPath", () => {
  it("keeps same-site paths", () => {
    expect(safeRedirectPath("/dashboard", "/x")).toBe("/dashboard");
    expect(safeRedirectPath("/employees?branch=1", "/x")).toBe("/employees?branch=1");
  });
  it("rejects off-site and malformed targets", () => {
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/a\nb", "", undefined, null, "dashboard"]) {
      expect(safeRedirectPath(bad as string | null | undefined, "/fallback")).toBe("/fallback");
    }
  });
});

describe("sessionPredatesPasswordChange", () => {
  const changed = new Date("2026-12-01T12:00:00Z");
  const sec = (d: string) => Math.floor(new Date(d).getTime() / 1000);
  it("revokes tokens issued before the password change", () => {
    expect(sessionPredatesPasswordChange(sec("2026-12-01T11:00:00Z"), changed)).toBe(true);
  });
  it("accepts tokens issued at or after the change", () => {
    expect(sessionPredatesPasswordChange(sec("2026-12-01T12:00:00Z"), changed)).toBe(false);
    expect(sessionPredatesPasswordChange(sec("2026-12-01T13:00:00Z"), changed)).toBe(false);
  });
  it("does nothing when no change is recorded", () => {
    expect(sessionPredatesPasswordChange(sec("2026-12-01T11:00:00Z"), null)).toBe(false);
  });
  it("revokes tokens with no issue time once a change is recorded", () => {
    expect(sessionPredatesPasswordChange(undefined, changed)).toBe(true);
  });
});
