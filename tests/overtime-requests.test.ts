import { describe, expect, it } from "vitest";
import {
  applyOvertimeApprovals,
  autoRequestVerdict,
  nextRequestsFrom,
  overtimeDedupeKey,
  overtimeRequestPolicy,
  scopesAllowDecision,
  shiftUsesRequests,
} from "@/lib/attendance/overtime-requests";

const FROM = new Date("2026-12-20T00:00:00Z");
const auto = overtimeRequestPolicy({
  overtimeEnabled: true,
  requireApprovalOvertime: true,
  overtimeMinMinutes: 30,
  overtimeRequestMode: "AUTO",
  overtimeApproverLevel: "DEPARTMENT",
  overtimeRequestsFrom: FROM,
});

const day = (overrides: Partial<Parameters<typeof autoRequestVerdict>[1]> = {}) => ({
  overtimeMinutes: 40,
  status: "OVERTIME",
  scheduleId: "s1",
  scheduledEnd: new Date("2026-12-21T20:00:00Z"),
  actualClockOut: new Date("2026-12-21T20:40:00Z"),
  date: new Date("2026-12-21T00:00:00Z"),
  hasPunchUnderReview: false,
  ...overrides,
});

describe("overtime request policy", () => {
  it("is off unless overtime is on, approval is required, a mode is chosen and a start exists", () => {
    expect(auto.active).toBe(true);
    expect(overtimeRequestPolicy(null).active).toBe(false);
    expect(overtimeRequestPolicy({ ...auto, overtimeRequestMode: "OFF", overtimeRequestsFrom: FROM }).active).toBe(false);
    expect(overtimeRequestPolicy({ requireApprovalOvertime: false, overtimeRequestMode: "AUTO", overtimeRequestsFrom: FROM }).active).toBe(false);
    expect(overtimeRequestPolicy({ overtimeEnabled: false, overtimeRequestMode: "AUTO", overtimeRequestsFrom: FROM }).active).toBe(false);
    expect(overtimeRequestPolicy({ overtimeRequestMode: "AUTO", overtimeRequestsFrom: null }).active).toBe(false);
  });

  it("starts when switched on and keeps that start while staying on (not retroactive)", () => {
    const now = new Date("2026-12-21T09:00:00Z");
    const after = { overtimeEnabled: true, requireApprovalOvertime: true, overtimeRequestMode: "AUTO" as const };
    expect(nextRequestsFrom({ before: null, after, now })).toEqual(now);
    expect(nextRequestsFrom({ before: { overtimeRequestMode: "OFF" }, after, now })).toEqual(now);
    expect(nextRequestsFrom({ before: { overtimeRequestMode: "MANUAL", overtimeRequestsFrom: FROM }, after, now })).toEqual(FROM);
    expect(nextRequestsFrom({ before: { overtimeRequestMode: "AUTO", overtimeRequestsFrom: FROM }, after: { ...after, overtimeRequestMode: "OFF" }, now })).toBeNull();
  });

  it("applies only to shifts that end at or after the start", () => {
    expect(shiftUsesRequests(auto, day())).toBe(true);
    expect(shiftUsesRequests(auto, day({ scheduledEnd: new Date("2026-12-19T20:00:00Z") }))).toBe(false);
  });
});

describe("automatic request after clock-out", () => {
  it("opens for 40 minutes over a 30-minute minimum", () => {
    expect(autoRequestVerdict(auto, day())).toEqual({ create: true, minutes: 40 });
  });
  it("does not open under the minimum", () => {
    expect(autoRequestVerdict(auto, day({ overtimeMinutes: 20 }))).toEqual({ create: false, reason: "BELOW_MINIMUM" });
  });
  it("waits while a punch is under location/trust review", () => {
    expect(autoRequestVerdict(auto, day({ hasPunchUnderReview: true }))).toEqual({ create: false, reason: "PUNCH_UNDER_REVIEW" });
  });
  it("needs an accepted clock-out and a shift", () => {
    expect(autoRequestVerdict(auto, day({ actualClockOut: null }))).toEqual({ create: false, reason: "NO_CLOCK_OUT" });
    expect(autoRequestVerdict(auto, day({ scheduleId: null }))).toEqual({ create: false, reason: "NO_SHIFT" });
  });
  it("does nothing in manual mode or for shifts before requests were on", () => {
    expect(autoRequestVerdict({ ...auto, mode: "MANUAL" }, day())).toEqual({ create: false, reason: "NOT_AUTO" });
    expect(autoRequestVerdict(auto, day({ scheduledEnd: new Date("2026-12-19T20:00:00Z") }))).toEqual({ create: false, reason: "BEFORE_START" });
  });
  it("keys one request per employee and attendance day", () => {
    expect(overtimeDedupeKey("emp1", new Date("2026-12-21T00:00:00Z"))).toBe("OT:emp1:2026-12-21");
  });
});

describe("who may decide", () => {
  const target = { branchId: "b1", departmentId: "d1" };
  const none = { tenant: false, branchIds: [], departmentIds: [], self: false };
  it("department level: managers of the employee's department, or company-wide approvers", () => {
    expect(scopesAllowDecision({ ...none, departmentIds: ["d1"] }, "DEPARTMENT", target)).toBe(true);
    expect(scopesAllowDecision({ ...none, departmentIds: ["d2"] }, "DEPARTMENT", target)).toBe(false);
    expect(scopesAllowDecision({ ...none, branchIds: ["b1"] }, "DEPARTMENT", target)).toBe(false);
    expect(scopesAllowDecision({ ...none, tenant: true }, "DEPARTMENT", target)).toBe(true);
  });
  it("branch level and HR level", () => {
    expect(scopesAllowDecision({ ...none, branchIds: ["b1"] }, "BRANCH", target)).toBe(true);
    expect(scopesAllowDecision({ ...none, branchIds: ["b2"] }, "BRANCH", target)).toBe(false);
    expect(scopesAllowDecision({ ...none, branchIds: ["b1"], departmentIds: ["d1"] }, "HR", target)).toBe(false);
    expect(scopesAllowDecision({ ...none, tenant: true }, "HR", target)).toBe(true);
  });
});

describe("payroll: only approved minutes for shifts under requests", () => {
  const d = (ymd: string, minutes: number, end = `${ymd}T20:00:00Z`) => ({
    date: new Date(`${ymd}T00:00:00Z`),
    overtimeMinutes: minutes,
    scheduledEnd: new Date(end),
    actualClockOut: new Date(end),
  });

  it("leaves everything unchanged when requests are off", () => {
    const days = [d("2026-12-21", 40)];
    const out = applyOvertimeApprovals(days, [], overtimeRequestPolicy(null));
    expect(out.days).toBe(days);
    expect(out.pendingDays).toBe(0);
  });

  it("pays approved, holds pending, drops rejected/unrequested, keeps shifts before the start", () => {
    const days = [d("2026-12-19", 50), d("2026-12-21", 40), d("2026-12-22", 45), d("2026-12-23", 35), d("2026-12-24", 60)];
    const requests = [
      { date: new Date("2026-12-21T00:00:00Z"), status: "APPROVED", proposedMinutes: 40, approvedMinutes: 40 },
      { date: new Date("2026-12-22T00:00:00Z"), status: "PENDING", proposedMinutes: 45, approvedMinutes: null },
      { date: new Date("2026-12-23T00:00:00Z"), status: "REJECTED", proposedMinutes: 35, approvedMinutes: null },
    ];
    const out = applyOvertimeApprovals(days, requests, auto);
    expect(out.days.map((x) => x.overtimeMinutes)).toEqual([50, 40, 0, 0, 0]);
    expect(out.pendingDays).toBe(1);
    expect(out.pendingMinutes).toBe(45);
    expect(out.unapprovedMinutes).toBe(35 + 60);
  });

  it("never pays more than the day's recorded overtime", () => {
    const out = applyOvertimeApprovals(
      [d("2026-12-21", 30)],
      [{ date: new Date("2026-12-21T00:00:00Z"), status: "APPROVED", proposedMinutes: 40, approvedMinutes: 40 }],
      auto,
    );
    expect(out.days[0].overtimeMinutes).toBe(30);
  });
});
