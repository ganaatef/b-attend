import { describe, it, expect } from "vitest";
import { legacyApprovalPermission, legacyApprovalWhere } from "@/lib/approvals/legacy-scope";
import { navItemsFor } from "@/components/layout/nav-items";
import type { PermissionAccessScopes } from "@/lib/auth/authorization";
const empty: PermissionAccessScopes = { tenant: false, branchIds: [], departmentIds: [], self: false };
describe("legacy approval permissions", () => {
  it("uses leave approval for leave and attendance approval for other requests", () => {
    expect(legacyApprovalPermission("LEAVE_REQUEST")).toBe("leave.approve");
    expect(legacyApprovalPermission("MISSING_CLOCK_OUT")).toBe("attendance.approve");
  });
  it("shows attendance only to attendance approvers and leave only to leave approvers", () => {
    const tenant = { ...empty, tenant: true };
    expect(legacyApprovalWhere("company", tenant, empty)).toEqual({ companyId: "company", OR: [{ AND: [{ type: { not: "LEAVE_REQUEST" } }, {}] }] });
    expect(legacyApprovalWhere("company", empty, tenant)).toEqual({ companyId: "company", OR: [{ AND: [{ type: "LEAVE_REQUEST" }, {}] }] });
    expect(legacyApprovalWhere("company", empty, empty)).toEqual({ companyId: "company", id: { in: [] } });
  });
  it("uses a historical branch or falls back to current branch without including superiors", () => {
    const branch = { ...empty, branchIds: ["branch"], superiorIds: ["boss"] };
    expect(legacyApprovalWhere("company", empty, branch)).toEqual({ companyId: "company", OR: [{ AND: [{ type: "LEAVE_REQUEST" }, { OR: [{ branchId: { in: ["branch"] } }, { branchId: null, employee: { branchId: { in: ["branch"] } } }], NOT: { employeeId: { in: ["boss"] } } }] }] });
  });
  it("includes approvals navigation for a leave-only assigned manager, not a regular employee", () => {
    expect(navItemsFor({ role: "EMPLOYEE", kind: "tenant", permissions: ["leave.approve"] }).some(x => x.href === "/approvals")).toBe(true);
    expect(navItemsFor({ role: "EMPLOYEE", kind: "tenant", permissions: ["leave.self.request"] }).some(x => x.href === "/approvals")).toBe(false);
  });
});
