import { describe, expect, it } from "vitest";
import { employeeDirectoryWhere, hasEmployeeCreationScope } from "@/lib/auth/employee-directory-scope";

const empty = { tenant: false, self: false, branchIds: [], departmentIds: [] };

describe("employee directory scope", () => {
  it("keeps organization-wide access inside the company and excludes deleted rows", () => {
    expect(employeeDirectoryWhere("qa-company", "qa-owner", { ...empty, tenant: true }))
      .toEqual({ companyId: "qa-company", deletedAt: null });
  });

  it("builds a union of only granted branch, department, and self scopes", () => {
    expect(employeeDirectoryWhere("qa-company", "qa-user", {
      ...empty, branchIds: ["qa-branch"], departmentIds: ["qa-department"], self: true,
    })).toEqual({
      companyId: "qa-company", deletedAt: null,
      OR: [{ branchId: { in: ["qa-branch"] } }, { departmentId: { in: ["qa-department"] } }, { userId: "qa-user" }],
    });
  });

  it("does not produce a company-wide query without a grant", () => {
    expect(employeeDirectoryWhere("qa-company", "qa-user", empty)).toBeNull();
    expect(hasEmployeeCreationScope({ ...empty, self: true })).toBe(false);
    expect(hasEmployeeCreationScope({ ...empty, branchIds: ["qa-branch"] })).toBe(true);
  });
});
