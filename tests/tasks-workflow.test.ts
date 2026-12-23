import { describe, expect, it } from "vitest";
import { approvalTarget, availableActions, canEditChecklist, canTransition, isOverdue, TASK_TRANSITIONS } from "@/lib/tasks/workflow";
import { parseChecklist } from "@/lib/tasks/service";
import { relationTo, scopeCovers, teamTaskWhere } from "@/lib/tasks/access";

const none = { tenant: false, branchIds: [] as string[], departmentIds: [] as string[], divisionIds: [] as string[], self: false };

describe("task workflow", () => {
  it("follows Assigned → In progress → Submitted → Completed", () => {
    expect(canTransition("start", "ASSIGNED", "assignee")).toBe(true);
    expect(canTransition("submit", "IN_PROGRESS", "assignee")).toBe(true);
    expect(canTransition("approve", "SUBMITTED", "reviewer")).toBe(true);
  });
  it("sends a change request back to the assignee, who can resubmit", () => {
    expect(TASK_TRANSITIONS.request_changes.to).toBe("CHANGES_REQUESTED");
    expect(canTransition("submit", "CHANGES_REQUESTED", "assignee")).toBe(true);
    expect(canTransition("start", "CHANGES_REQUESTED", "assignee")).toBe(true);
  });
  it("keeps each side to its own actions", () => {
    expect(canTransition("approve", "SUBMITTED", "assignee")).toBe(false);
    expect(canTransition("submit", "IN_PROGRESS", "reviewer")).toBe(false);
    expect(canTransition("cancel", "IN_PROGRESS", "assignee")).toBe(false);
  });
  it("refuses skipped or final-state moves", () => {
    expect(canTransition("submit", "ASSIGNED", "assignee")).toBe(false);
    expect(canTransition("approve", "IN_PROGRESS", "reviewer")).toBe(false);
    for (const action of Object.keys(TASK_TRANSITIONS) as Array<keyof typeof TASK_TRANSITIONS>) {
      expect(canTransition(action, "COMPLETED", "reviewer")).toBe(false);
      expect(canTransition(action, "CANCELLED", "assignee")).toBe(false);
    }
  });
  it("lists only the actions open to the viewer", () => {
    expect(availableActions("SUBMITTED", { assignee: true, reviewer: false })).toEqual([]);
    expect(availableActions("SUBMITTED", { assignee: false, reviewer: true }).sort()).toEqual(["approve", "cancel", "request_changes"]);
  });
  it("closes a 'not done' report as not completed", () => {
    expect(approvalTarget("DONE")).toBe("COMPLETED");
    expect(approvalTarget("NOT_DONE")).toBe("NOT_COMPLETED");
    expect(canEditChecklist("IN_PROGRESS")).toBe(true);
    expect(canEditChecklist("SUBMITTED")).toBe(false);
  });

  it("reads checklist steps one per line, dropping bullets and blanks", () => {
    expect(parseChecklist("- Open the store\n\n• Count boxes \n")).toEqual(["Open the store", "Count boxes"]);
    expect(parseChecklist(Array.from({ length: 31 }, (_, i) => `s${i}`))).toBe("too_long");
  });

  it("counts as overdue only while work is still owed", () => {
    const past = new Date(Date.now() - 60_000);
    expect(isOverdue({ status: "IN_PROGRESS", dueAt: past })).toBe(true);
    expect(isOverdue({ status: "SUBMITTED", dueAt: past })).toBe(false);
    expect(isOverdue({ status: "COMPLETED", dueAt: past })).toBe(false);
    expect(isOverdue({ status: "ASSIGNED", dueAt: null })).toBe(false);
  });
});

describe("task scope", () => {
  it("covers by branch or department, never by SELF", () => {
    expect(scopeCovers({ ...none, branchIds: ["b1"] }, { branchId: "b1", departmentId: null })).toBe(true);
    expect(scopeCovers({ ...none, departmentIds: ["d1"] }, { branchId: "b2", departmentId: "d1" })).toBe(true);
    expect(scopeCovers({ ...none, self: true }, { branchId: "b1", departmentId: "d1" })).toBe(false);
    expect(teamTaskWhere(none)).toBeNull();
    expect(teamTaskWhere({ ...none, tenant: true })).toEqual({});
  });
  it("a directorate manager covers the directorate across branches and departments", () => {
    const scope = { ...none, divisionIds: ["v1"] };
    expect(scopeCovers(scope, { divisionId: "v1", branchId: "b9", departmentId: "d9" })).toBe(true);
    expect(scopeCovers(scope, { divisionId: "v2", branchId: "b9", departmentId: "d9" })).toBe(false);
    expect(teamTaskWhere(scope)).toEqual({ OR: [{ divisionId: { in: ["v1"] } }] });
  });

  it("never lets someone review their own task", () => {
    const scopes = { view: { ...none, tenant: true }, manage: { ...none, tenant: true } };
    const actor = { companyId: "c", userId: "u1", role: "HR_ADMIN", email: "" };
    expect(relationTo(scopes, actor, { assigneeEmployeeId: "e", assigneeUserId: "u1", branchId: null, departmentId: null })).toEqual({ assignee: true, reviewer: false, viewer: true });
    expect(relationTo(scopes, actor, { assigneeEmployeeId: "e", assigneeUserId: "u2", branchId: null, departmentId: null }).reviewer).toBe(true);
  });
});
