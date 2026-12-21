import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  leave: vi.fn(),
  employee: vi.fn(),
  tx: vi.fn(),
  decide: vi.fn(),
  apply: vi.fn(),
  push: vi.fn(),
  allow: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: { leaveRequest: { findFirst: h.leave }, employee: { findFirst: h.employee }, $transaction: h.tx } }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => ({
  kind: "tenant", tenantId: "company-a", sub: "manager", email: "manager@example.com", role: "HR_ADMIN",
}) }));
vi.mock("@/lib/auth/authorization", () => ({ evaluatePermission: h.allow }));
vi.mock("@/lib/auth/audit", () => ({ logTenantEvent: async () => {} }));
vi.mock("@/lib/attendance/holidays", () => ({ loadHolidayYmds: async () => new Set(["2026-12-21"]) }));
vi.mock("@/lib/hr/leave-balances", () => ({
  applyLeaveBalanceChange: h.apply, checkLeaveBalance: async () => ({ ok: true }), ensureLeaveBalances: async () => {},
}));
vi.mock("@/lib/push/employee-updates", () => ({ queueEmployeeMobileUpdate: h.push }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { approveLeaveRequestAction, rejectLeaveRequestAction } from "@/app/(tenant)/hr/actions";

beforeEach(() => {
  vi.resetAllMocks();
  h.leave.mockResolvedValue({
    id: "leave-a", employeeId: "employee-a", status: "PENDING", leaveTypeId: "type-a", daysCount: 1,
    startDate: new Date("2026-12-21T00:00:00Z"), endDate: new Date("2026-12-21T00:00:00Z"),
  });
  h.employee.mockResolvedValue({ branchId: "branch-a", departmentId: "department-a", userId: "worker" });
  h.allow.mockResolvedValue({ allowed: true, source: "assignment" });
  h.decide.mockResolvedValue({ count: 1 });
  h.tx.mockImplementation(async (callback) => {
    const result = await callback({ leaveRequest: { updateMany: h.decide } });
    expect(h.push).not.toHaveBeenCalled();
    return result;
  });
});

it.each([
  ["approved", approveLeaveRequestAction],
  ["rejected", rejectLeaveRequestAction],
])("queues exactly once after the %s transaction resolves", async (_label, action) => {
  expect(await action("leave-a")).toEqual({ ok: true });
  expect(h.push).toHaveBeenCalledExactlyOnceWith({ companyId: "company-a", employeeId: "employee-a" });
});

it("does not queue or change a balance when another decision already won", async () => {
  h.decide.mockResolvedValue({ count: 0 });
  expect(await rejectLeaveRequestAction("leave-a")).toEqual({ ok: false, error: "Request is not pending" });
  expect(h.apply).not.toHaveBeenCalled();
  expect(h.push).not.toHaveBeenCalled();
});
