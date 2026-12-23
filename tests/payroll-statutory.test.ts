import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, resolveRule } from "@/lib/hr/payroll-rules";
import { calcIncomeTax, calcMartyrsFund, calcOvertime, calcSocialInsurance } from "@/lib/hr/payroll-statutory";

const at = new Date("2026-06-01T00:00:00Z");
const si = resolveRule(DEFAULT_RULES, "social_insurance", at)!.value;
const tx = resolveRule(DEFAULT_RULES, "income_tax", at)!.value;
const mf = resolveRule(DEFAULT_RULES, "martyrs_fund", at)!.value;
const ot = resolveRule(DEFAULT_RULES, "overtime", at)!.value;

describe("statutory calculators", () => {
  it("insurance 10,000 wage: 1,100 employee / 1,875 employer", () => {
    const r = calcSocialInsurance(10000, true, si);
    expect(r.employee).toBe(1100); expect(r.employer).toBe(1875);
  });
  it("insurance clamps to min and max", () => {
    expect(calcSocialInsurance(1000, true, si).clamped).toBe("MIN");
    expect(calcSocialInsurance(30000, true, si).insurableWage).toBe(16700);
  });
  it("not enrolled pays nothing", () => {
    expect(calcSocialInsurance(10000, false, si).employee).toBe(0);
  });
  it("tax: 10,000 monthly taxable -> annual 120,000-20,000=100,000", () => {
    // 0-40k @0, 40-55k @10% =1500, 55-70k @15% =2250, 70-100k @20% =6000 => 9750
    const r = calcIncomeTax(10000, tx);
    expect(r.annualTax).toBe(9750); expect(r.monthlyTax).toBe(812.5);
  });
  it("tax: low income is zero", () => { expect(calcIncomeTax(3000, tx).monthlyTax).toBe(0); });
  it("tax: flags taper above 600k", () => { expect(calcIncomeTax(60000, tx).needsAccountant).toBe(true); });
  it("martyrs fund 0.05%", () => { expect(calcMartyrsFund(10000, mf)).toBe(5); });
  it("overtime tiers: 6000 wage, hourly 25", () => {
    const r = calcOvertime(6000, { day: 2, night: 1, restDay: 1 }, ot);
    expect(r.pay).toBe(25 * (2 * 1.35 + 1.7 + 2));
  });
});

import { classifyOvertimeDay, sumOvertime } from "@/lib/hr/payroll-statutory";
describe("overtime classification", () => {
  const mk = (iso: string, over: number, worked: number, end?: string, status = "OVERTIME") => ({
    date: new Date(iso), status, workedMinutes: worked, overtimeMinutes: over, scheduledEnd: end ? new Date(end) : null,
  });
  it("weekday overtime before 19:00 Cairo is day tier", () => {
    // Mon 2026-06-01, shift ends 17:00 Cairo (UTC+3 in June = 14:00Z), 2h OT -> 17-19 day
    const r = classifyOvertimeDay(mk("2026-06-01T00:00:00+03:00", 120, 600, "2026-06-01T14:00:00Z"), ot);
    expect(r).toMatchObject({ day: 2, night: 0, restDay: 0 });
  });
  it("overtime crossing 19:00 splits day/night", () => {
    const r = classifyOvertimeDay(mk("2026-06-01T00:00:00+03:00", 180, 660, "2026-06-01T15:00:00Z"), ot); // ends 18:00 local, 18-21
    expect(r.day).toBe(1); expect(r.night).toBe(2);
  });
  it("night starts by the company's own clock", () => {
    // 15:00Z is 18:00 in Cairo and 19:00 in Dubai.
    const day = mk("2026-06-01T00:00:00Z", 180, 660, "2026-06-01T15:00:00Z");
    const cairo = classifyOvertimeDay(day, ot), dubai = classifyOvertimeDay(day, ot, "Asia/Dubai");
    expect(dubai.night).toBe(cairo.night + 1);
    expect(dubai.day + dubai.night).toBe(cairo.day + cairo.night);
  });

  it("Friday is rest day", () => {
    const r = classifyOvertimeDay(mk("2026-06-05T00:00:00+03:00", 240, 240), ot);
    expect(r.restDay).toBe(4);
  });
  it("cap: 8h regular + 5h OT -> 4h paid, 1h excess", () => {
    const r = classifyOvertimeDay(mk("2026-06-01T00:00:00+03:00", 300, 780, "2026-06-01T14:00:00Z"), ot);
    expect(r.excessHours).toBe(1); expect(r.day + r.night).toBe(4);
    expect(sumOvertime([r]).excessHours).toBe(1);
  });
});

import { dayKeyFromYmd, shiftInstants } from "@/lib/time/tenant-time";
describe("overtime classification with tenant-zone shift times", () => {
  const dayOf = (ymd: string, start: string, end: string, over: number) => ({
    date: dayKeyFromYmd(ymd),
    status: "OVERTIME",
    workedMinutes: 480 + over,
    overtimeMinutes: over,
    scheduledEnd: shiftInstants(ymd, start, end, "Africa/Cairo").expectedEnd,
  });

  it("puts 2h after a 09:00–17:00 Cairo winter shift in the day tier", () => {
    // A server-zone (UTC) build of 17:00 would be 19:00 Cairo and land in the night tier.
    expect(classifyOvertimeDay(dayOf("2026-12-21", "09:00", "17:00", 120), ot)).toMatchObject({ day: 2, night: 0, restDay: 0 });
  });

  it("puts overtime after a 22:00–06:00 night shift ending at 06:00 Cairo in the day tier", () => {
    expect(classifyOvertimeDay(dayOf("2026-12-21", "22:00", "06:00", 60), ot)).toMatchObject({ day: 1, night: 0 });
  });

  it("reads Friday from the day key whatever the server zone", () => {
    expect(classifyOvertimeDay(dayOf("2026-12-25", "09:00", "17:00", 60), ot).restDay).toBe(1);
  });
});
