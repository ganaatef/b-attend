import { describe, expect, it } from "vitest";

import { localizeServerError } from "@/lib/server-errors";

describe("server error messages", () => {
  it("keeps English for English readers", () => {
    expect(localizeServerError("Branch not found", "en")).toBe("Branch not found");
  });

  it("translates known messages for Arabic readers", () => {
    expect(localizeServerError("Select at least one employee", "ar")).toBe("اختر موظفًا واحدًا على الأقل.");
    expect(localizeServerError("Plan limit reached (3 branches).", "ar")).toContain("باقتك");
  });

  it("never shows unknown English text in Arabic but keeps Arabic messages", () => {
    expect(localizeServerError("Too small: expected string to have >=1 characters", "ar")).toMatch(/[\u0600-\u06FF]/);
    expect(localizeServerError("الاسم مطلوب", "ar")).toBe("الاسم مطلوب");
    expect(localizeServerError(undefined, "ar")).toBe("");
  });
});
