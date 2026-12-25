import { describe, expect, it } from "vitest";
import { scheduleScopeWhere, scheduleInScope, scheduleEmployeeSelect, scheduleBranchSelect, schedulePolicySelect } from "@/lib/schedules/web-scope";
const scope = { tenant: false, self: false, branchIds: ["old"], departmentIds: ["dept"], divisionIds: ["div"], employeeIds: ["direct"], superiorIds: ["boss"] };
describe("web schedule read scope and payload", () => {
  it("retains company boundary and historical branch, combines team scopes", () => {
    expect(scheduleScopeWhere("co", scope)).toEqual({ companyId: "co", employee: { companyId: "co" }, AND: [
      { OR: [
        { branchId: { in: ["old"] } }, { branchId: null, employee: { branchId: { in: ["old"] } } },
        { employee: { departmentId: { in: ["dept"] } } }, { employee: { divisionId: { in: ["div"] } } },
        { employeeId: { in: ["direct"] } },
      ] }, { employeeId: { notIn: ["boss"] } },
    ] });
    expect(scheduleScopeWhere("co", { ...scope, tenant: true })).toEqual({ companyId: "co", employee: { companyId: "co" } });
  });
  it("checks the recorded branch, current department, direct employee and superior exclusion", () => {
    const e = { id: "worker", branchId: "new", departmentId: "other", divisionId: "other" };
    expect(scheduleInScope(scope, e, "old")).toBe(true);
    expect(scheduleInScope(scope, e, "new")).toBe(false);
    expect(scheduleInScope(scope, { ...e, departmentId: "dept" }, "new")).toBe(true);
    expect(scheduleInScope(scope, { ...e, id: "direct" }, "new")).toBe(true);
    expect(scheduleInScope(scope, { ...e, id: "boss" }, "old")).toBe(false);
  });
  it("only selects fields needed by the client pickers", () => {
    expect(Object.keys(scheduleEmployeeSelect).sort()).toEqual(["branchId", "employeeCode", "fullName", "id"]);
    expect(Object.keys(scheduleBranchSelect).sort()).toEqual(["id", "name"]);
    expect(Object.keys(schedulePolicySelect).sort()).toEqual(["endTime", "id", "name", "startTime", "weekendDays"]);
  });
});
