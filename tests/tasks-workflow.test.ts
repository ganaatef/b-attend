import { describe, expect, it } from "vitest";
import { availableActions, canTransition, isOverdue, TASK_TRANSITIONS } from "@/lib/tasks/workflow";
import { relationTo, scopeCovers, teamTaskWhere } from "@/lib/tasks/access";

const none = { tenant: false, branchIds: [], departmentIds: [], self: false };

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
  it("never lets someone review their own task", () => {
    const scopes = { view: { ...none, tenant: true }, manage: { ...none, tenant: true } };
    const actor = { companyId: "c", userId: "u1", role: "HR_ADMIN", email: "" };
    expect(relationTo(scopes, actor, { assigneeUserId: "u1", branchId: null, departmentId: null })).toEqual({ assignee: true, reviewer: false, viewer: true });
    expect(relationTo(scopes, actor, { assigneeUserId: "u2", branchId: null, departmentId: null }).reviewer).toBe(true);
  });
});
