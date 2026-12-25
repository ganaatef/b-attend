import { describe, expect, it } from "vitest";

import { PLATFORM_PAGE_ROLES, canViewPlatformPage, platformDashboardDestination } from "@/lib/auth/platform-pages";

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

  it("limits global settings and audit details to the super admin", () => {
    for (const role of ["BILLING_ADMIN", "SALES_ADMIN", "SUPPORT_AGENT", "EMPLOYEE", null]) {
      expect(canViewPlatformPage("audit", role)).toBe(false);
      expect(canViewPlatformPage("settings", role)).toBe(false);
    }
  });

  it("always lets the super admin in", () => {
    for (const page of Object.keys(PLATFORM_PAGE_ROLES) as Array<keyof typeof PLATFORM_PAGE_ROLES>) {
      expect(canViewPlatformPage(page, "SUPER_ADMIN")).toBe(true);
    }
  });
});

describe("platform dashboard landing pages", () => {
  it("reserves the shared executive dashboard for the super admin", () => {
    expect(platformDashboardDestination("SUPER_ADMIN")).toBeNull();
    expect(platformDashboardDestination("SALES_ADMIN")).toBe("/admin/leads");
    expect(platformDashboardDestination("SUPPORT_AGENT")).toBe("/admin/support");
    expect(platformDashboardDestination("BILLING_ADMIN")).toBe("/admin/invoices");
    expect(platformDashboardDestination("UNKNOWN")).toBe("/");
  });
});
