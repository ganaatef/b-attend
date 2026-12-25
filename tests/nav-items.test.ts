import { describe, expect, it } from "vitest";
import { navItemsFor } from "@/components/layout/nav-items";

const hrefs = (role: string, permissions: string[]) => navItemsFor({ role, kind: "tenant", permissions }).map((i) => i.href);

describe("platform navigation", () => {
  it("matches super-admin-only audit and settings page guards", () => {
    for (const role of ["BILLING_ADMIN", "SALES_ADMIN", "SUPPORT_AGENT"]) {
      const links = navItemsFor({ kind: "platform", role }).map((item) => item.href);
      expect(links).not.toContain("/admin/audit");
      expect(links).not.toContain("/admin/settings");
    }
    const links = navItemsFor({ kind: "platform", role: "SUPER_ADMIN" }).map((item) => item.href);
    expect(links).toEqual(expect.arrayContaining(["/admin/audit", "/admin/settings"]));
  });
});

describe("tenant navigation", () => {
  it("hides links whose page still refuses the user's role", () => {
    const lead = hrefs("EMPLOYEE", ["employees.view", "schedules.manage", "attendance.approve"]);
    for (const h of ["/hr", "/hr/departments", "/hr/job-titles", "/policies"]) expect(lead).not.toContain(h);
    const manager = hrefs("BRANCH_MANAGER", ["employees.view", "employees.edit", "billing.view"]);
    expect(manager).not.toContain("/hr/warnings");
    expect(manager).not.toContain("/billing");
    expect(hrefs("HR_ADMIN", ["billing.view"])).not.toContain("/billing");
    expect(hrefs("COMPANY_OWNER", ["billing.view", "employees.view"])).toEqual(expect.arrayContaining(["/billing", "/hr"]));
  });

  it("keeps personal links for an employee given a management role", () => {
    const lead = hrefs("EMPLOYEE", ["employees.view", "attendance.approve"]);
    expect(lead).toEqual(expect.arrayContaining(["/employees", "/today", "/clock", "/my-schedule", "/my-leave"]));
    expect(new Set(lead).size).toBe(lead.length);
  });
});
