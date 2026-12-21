import { describe, expect, it } from "vitest";
import { dayPayFor, evaluateAttendanceRules, EGYPT_TEMPLATE, ruleAmount, type AttendanceRuleDef, type RuleDay } from "@/lib/hr/attendance-rules";

const key = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
const day = (ymd: string, over: Partial<RuleDay> = {}): RuleDay => ({
  date: key(ymd), status: "ON_TIME", lateMinutes: 0, earlyLeaveMinutes: 0,
  actualClockIn: new Date(`${ymd}T07:00:00Z`), actualClockOut: new Date(`${ymd}T15:00:00Z`), ...over,
});
const rule = (over: Partial<AttendanceRuleDef>): AttendanceRuleDef => ({
  id: Math.random().toString(36).slice(2), kind: "PENALTY", trigger: "LATE", minMinutes: 15, maxMinutes: 30,
  fromOccurrence: 1, toOccurrence: null, amountType: "DAY_FRACTION", value: 0.25, effectiveFrom: key("2026-01-01"), active: true, ...over,
});
const template = (from = "2026-01-01") => EGYPT_TEMPLATE.map((r, i) => ({ ...r, id: `t${i}`, effectiveFrom: key(from), active: true }));
const monthStart = key("2026-03-01");

describe("attendance rules", () => {
  it("day pay: monthly ÷ 30, daily rate, hourly × 8", () => {
    expect(dayPayFor({ salaryType: "MONTHLY", baseSalary: 6000 })).toBe(200);
    expect(dayPayFor({ salaryType: "DAILY", baseSalary: 0, dailyRate: 250 })).toBe(250);
    expect(dayPayFor({ salaryType: "HOURLY", baseSalary: 0, hourlyRate: 40 })).toBe(320);
    expect(ruleAmount({ amountType: "FIXED", value: 150 }, 200)).toBe(150);
    expect(ruleAmount({ amountType: "DAY_FRACTION", value: 0 }, 200)).toBe(0);
  });

  it("Egyptian template: late 20 min three times → warning, quarter day, half day", () => {
    const days = [day("2026-03-02", { lateMinutes: 20 }), day("2026-03-03", { lateMinutes: 20 }), day("2026-03-04", { lateMinutes: 25 })];
    const out = evaluateAttendanceRules({ rules: template(), days, dayPay: 200, monthStart });
    expect(out.hits.map((h) => h.amount)).toEqual([0, 50, 100]);
    expect(out.deductions).toBe(150);
    expect(out.warnings).toBe(1);
  });

  it("bands are counted separately: 45 min late is its own first time", () => {
    const days = [day("2026-03-02", { lateMinutes: 20 }), day("2026-03-03", { lateMinutes: 45 })];
    const out = evaluateAttendanceRules({ rules: template(), days, dayPay: 200, monthStart });
    expect(out.deductions).toBe(0 + 50);
  });

  it("lateness under the first band is not penalised", () => {
    const out = evaluateAttendanceRules({ rules: template(), days: [day("2026-03-02", { lateMinutes: 10 })], dayPay: 200, monthStart });
    expect(out.hits).toHaveLength(0);
  });

  it("absence adds a penalty day; a second forgotten clock-out a quarter day", () => {
    const days = [
      day("2026-03-02", { status: "ABSENT", actualClockIn: null, actualClockOut: null }),
      day("2026-03-03", { status: "MISSING_CLOCK_OUT", actualClockOut: null }),
      day("2026-03-04", { status: "MISSING_CLOCK_OUT", actualClockOut: null }),
    ];
    const out = evaluateAttendanceRules({ rules: template(), days, dayPay: 200, monthStart });
    expect(out.deductions).toBe(200 + 50);
  });

  it("perfect month earns the incentive; one absence spoils it", () => {
    const good = [day("2026-03-02", { lateMinutes: 4 }), day("2026-03-03")];
    expect(evaluateAttendanceRules({ rules: template(), days: good, dayPay: 200, monthStart }).incentives).toBe(200);
    const bad = [...good, day("2026-03-04", { status: "ABSENT", actualClockIn: null, actualClockOut: null })];
    expect(evaluateAttendanceRules({ rules: template(), days: bad, dayPay: 200, monthStart }).incentives).toBe(0);
  });

  it("not retroactive: days before the rule's start do not count, even toward later times", () => {
    const days = [day("2026-03-02", { lateMinutes: 20 }), day("2026-03-10", { lateMinutes: 20 })];
    const out = evaluateAttendanceRules({ rules: template("2026-03-05"), days, dayPay: 200, monthStart });
    expect(out.hits).toHaveLength(1);
    expect(out.hits[0].occurrence).toBe(1);
    expect(out.deductions).toBe(0);
    // A rule started mid-month gives no perfect-attendance incentive that month.
    expect(out.incentives).toBe(0);
  });

  it("switched-off rules do nothing; fixed amounts and caps on times work", () => {
    const days = ["02", "03", "04", "05"].map((d) => day(`2026-03-${d}`, { earlyLeaveMinutes: 30 }));
    const rules = [
      rule({ trigger: "EARLY_LEAVE", minMinutes: 10, maxMinutes: null, fromOccurrence: 2, toOccurrence: 3, amountType: "FIXED", value: 75 }),
      rule({ trigger: "EARLY_LEAVE", minMinutes: 10, maxMinutes: null, value: 1, active: false }),
    ];
    const out = evaluateAttendanceRules({ rules, days, dayPay: 200, monthStart });
    expect(out.deductions).toBe(150);
  });
});
