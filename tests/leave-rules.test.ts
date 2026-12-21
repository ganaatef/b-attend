import { describe, expect, it } from "vitest";
import {
  DEFAULT_LEAVE_TYPES,
  applyLeaveTransition,
  availableLeaveDays,
  defaultLeaveTypeRows,
  hasLeaveCap,
  initialLeaveBalance,
  leaveDayKeys,
  leaveDaysCount,
  leaveFitsBalance,
  leaveTypeArabicName,
  leaveTypeDisplayName,
  leaveYear,
  yearDayKeyRange,
} from "@/lib/hr/leave-rules";

describe("default leave types", () => {
  it("are the Egyptian defaults with stable codes", () => {
    const byCode = Object.fromEntries(DEFAULT_LEAVE_TYPES.map((t) => [t.code, t]));
    expect(Object.keys(byCode)).toEqual(["ANNUAL", "CASUAL", "SICK", "UNPAID"]);
    expect(byCode.ANNUAL).toMatchObject({ paid: true, annualAllowanceDays: 21 });
    expect(byCode.CASUAL).toMatchObject({ paid: true, annualAllowanceDays: 6 });
    expect(byCode.SICK).toMatchObject({ paid: true, annualAllowanceDays: 0, requiresApproval: true, requiresDocument: true });
    expect(byCode.UNPAID).toMatchObject({ paid: false, annualAllowanceDays: 0 });
  });

  it("only annual and casual leave have a yearly cap", () => {
    expect(DEFAULT_LEAVE_TYPES.filter(hasLeaveCap).map((t) => t.code)).toEqual(["ANNUAL", "CASUAL"]);
  });

  it("builds rows for one company", () => {
    const rows = defaultLeaveTypeRows("company-1");
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.companyId === "company-1" && r.active)).toBe(true);
  });

  it("shows built-in names in Arabic and keeps names a company chose", () => {
    expect(leaveTypeDisplayName({ code: "ANNUAL", name: "Annual Leave" }, true)).toBe("إجازة سنوية");
    expect(leaveTypeDisplayName({ code: "ANNUAL", name: "Annual Leave" }, false)).toBe("Annual Leave");
    expect(leaveTypeDisplayName({ code: "ANNUAL", name: "إجازة اعتيادية" }, true)).toBe("إجازة اعتيادية");
    expect(leaveTypeDisplayName({ code: "HAJJ", name: "Hajj" }, true)).toBe("Hajj");
    expect(leaveTypeArabicName({ code: "SICK", name: "Sick Leave" })).toBe("إجازة مرضية");
    expect(leaveTypeArabicName({ code: "HAJJ", name: "Hajj" })).toBeNull();
  });
});

describe("leave dates", () => {
  it("counts calendar days inclusively", () => {
    expect(leaveDaysCount("2026-12-21", "2026-12-21")).toBe(1);
    expect(leaveDaysCount("2026-12-21", "2026-12-23")).toBe(3);
    expect(leaveDaysCount("2026-12-23", "2026-12-21")).toBeLessThan(1);
    // Across Cairo's DST change: still whole days.
    expect(leaveDaysCount("2026-04-20", "2026-05-05")).toBe(16);
  });

  it("takes the balance year from the day key, also for legacy Cairo-midnight keys", () => {
    expect(leaveYear(new Date("2027-01-01T00:00:00Z"))).toBe(2027);
    // Written by a server in Cairo as local midnight of 1 January.
    expect(leaveYear(new Date("2026-12-31T22:00:00Z"))).toBe(2027);
    expect(leaveYear(new Date("2026-12-31T00:00:00Z"))).toBe(2026);
  });

  it("bounds a year so legacy keys land in it", () => {
    const { gte, lt } = yearDayKeyRange(2027);
    const legacyJan1 = new Date("2026-12-31T22:00:00Z");
    expect(legacyJan1 >= gte && legacyJan1 < lt).toBe(true);
    const dec31 = new Date("2026-12-31T00:00:00Z");
    expect(dec31 >= gte && dec31 < lt).toBe(false);
  });

  it("walks every day key of a leave", () => {
    const keys = leaveDayKeys(new Date("2026-12-30T00:00:00Z"), new Date("2027-01-02T00:00:00Z"));
    expect(keys.map((k) => k.toISOString().slice(0, 10))).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("leave balance arithmetic", () => {
  it("starts a year from the allowance and the requests already made", () => {
    expect(initialLeaveBalance(21)).toEqual({ openingBalance: 21, accrued: 0, used: 0, pending: 0, remaining: 21 });
    expect(initialLeaveBalance(21, 5, 2)).toEqual({ openingBalance: 21, accrued: 0, used: 5, pending: 2, remaining: 16 });
  });

  it("moves pending to used on approval", () => {
    let b = initialLeaveBalance(21);
    b = applyLeaveTransition(b, "request", 3);
    expect(b).toMatchObject({ pending: 3, used: 0, remaining: 21 });
    expect(availableLeaveDays(b)).toBe(18);
    b = applyLeaveTransition(b, "approve", 3);
    expect(b).toMatchObject({ pending: 0, used: 3, remaining: 18 });
  });

  it("releases pending days on rejection or cancellation", () => {
    let b = applyLeaveTransition(initialLeaveBalance(6), "request", 2);
    b = applyLeaveTransition(b, "reject", 2);
    expect(b).toMatchObject({ pending: 0, used: 0, remaining: 6 });
    b = applyLeaveTransition(applyLeaveTransition(b, "request", 1), "cancel", 1);
    expect(b).toMatchObject({ pending: 0, used: 0, remaining: 6 });
  });

  it("uses days at once for a type that needs no approval", () => {
    const b = applyLeaveTransition(initialLeaveBalance(6), "requestApproved", 2);
    expect(b).toMatchObject({ pending: 0, used: 2, remaining: 4 });
  });

  it("refuses requests beyond what is available, counting pending days", () => {
    const b = applyLeaveTransition(initialLeaveBalance(6), "request", 4);
    expect(leaveFitsBalance(b, "request", 2)).toBe(true);
    expect(leaveFitsBalance(b, "request", 3)).toBe(false);
    // The pending request itself still fits on approval.
    expect(leaveFitsBalance(b, "approve", 4)).toBe(true);
    expect(leaveFitsBalance({ remaining: 2, pending: 4 }, "approve", 4)).toBe(false);
  });

  it("never caps uncapped types or companies that allow negative balances", () => {
    expect(leaveFitsBalance(null, "request", 30)).toBe(true);
    expect(leaveFitsBalance({ remaining: 0, pending: 0 }, "request", 5, true)).toBe(true);
  });
});
