import { describe, expect, it } from "vitest";

import { PLATFORM_PAGE_ROLES, canViewPlatformPage } from "@/lib/auth/platform-pages";

describe("restricted admin pages", () => {
  it("shows payments to billing, usage reports to billing and sales, users and system to super admins", () => {
    expect(canViewPlatformPage("payments", "BILLING_ADMIN")).toBe(true);
    expect(canViewPlatformPage("payments", "SALES_ADMIN")).toBe(false);
    expect(canViewPlatformPage("reports", "SALES_ADMIN")).toBe(true);
    expect(canViewPlatformPage("reports", "SUPPORT_AGENT")).toBe(false);
    expect(canViewPlatformPage("users", "BILLING_ADMIN")).toBe(false);
    expect(canViewPlatformPage("system", "SUPPORT_AGENT")).toBe(false);
    expect(canViewPlatformPage("system", null)).toBe(false);
  });

  it("always lets the super admin in", () => {
    for (const page of Object.keys(PLATFORM_PAGE_ROLES) as Array<keyof typeof PLATFORM_PAGE_ROLES>) {
      expect(canViewPlatformPage(page, "SUPER_ADMIN")).toBe(true);
    }
  });
});
