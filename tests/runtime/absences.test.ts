/** Runtime tests — absences without a schedule, and what a manager may turn them into. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { recordAbsences } from "@/lib/attendance/record-absences";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { closingDetail, settleAbsences, type AbsenceAction } from "@/lib/mobile/closing";
import { managerScopes } from "@/lib/mobile/manager";
import { employeeRuleOutcome } from "@/lib/hr/attendance-rules-db";
import { calculatePayrollLine } from "@/lib/hr/payroll";
import { dayKeyFromYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const u = `ab${process.pid}${Math.random().toString(36).slice(2, 7)}`;
let companyId: string, planId: string;
let owner: { companyId: string; userId: string; role: string; email: string; employeeId: string };
const emp: Record<string, string> = {};
const user: Record<string, string> = {};
const n = (day: number) => `2026-11-${String(day).padStart(2, "0")}`;

const absent = async (who: string) => (await db.attendanceDay.findMany({ where: { employeeId: emp[who], status: "ABSENT" }, orderBy: { date: "asc" } })).map((d) => Number(ymdFromDayKey(d.date).slice(8)));
const settle = async (who: string, days: number[], how: AbsenceAction, as = owner) => settleAbsences(as, await managerScopes(as), emp[who], days.map(n), how);
const errors = (r: Awaited<ReturnType<typeof settle>>) => (r.ok ? r.results.map((x) => x.error ?? "ok") : r.error);
const punch = (who: string, at: string) => db.punch.create({ data: { companyId, employeeId: emp[who], type: "CLOCK_IN", timestamp: new Date(at), source: "MOBILE_APP", status: "ACCEPTED" } });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-30T12:00:00Z") });
  planId = (await db.plan.create({ data: { slug: u, name: u, priceMonthly: 0, maxBranches: 5, maxEmployees: 50 } })).id;
  companyId = (await db.tenant.create({ data: { slug: u, name: u, status: "ACTIVE", ownerName: "O", ownerEmail: `${u}@x.test`, ownerPhone: "0", subscription: { create: { planId, status: "ACTIVE" } }, settings: { create: { autoAbsenceFrom: new Date("2026-11-01T08:00:00Z") } } } })).id;
  const o = await db.user.create({ data: { companyId, name: "Owner", email: `${u}@x.test`, passwordHash: "x", role: "COMPANY_OWNER" } });
  owner = { companyId, userId: o.id, role: "COMPANY_OWNER", email: o.email, employeeId: "" };
  const chief = await db.user.create({ data: { companyId, name: "Chief", email: `chief-${u}@x.test`, passwordHash: "x", role: "EMPLOYEE" } });
  user.chief = chief.id;
  const division = await db.division.create({ data: { companyId, name: "Ops", active: true, managerUserId: chief.id } });
  for (const [code, extra] of [["flex", { divisionId: division.id }], ["fixed", { weeklyDaysOff: "FRIDAY" }], ["planned", {}], ["never", {}], ["exempt", { attendanceExempt: true }]] as const) {
    emp[code] = (await db.employee.create({ data: { companyId, employeeCode: code, fullName: code, status: "ACTIVE", startDate: new Date("2026-01-01"), ...extra } })).id;
  }
  for (const who of ["flex", "fixed", "planned", "exempt"]) { await punch(who, "2026-11-02T07:00:00Z"); await recalculateAttendanceDay({ employeeId: emp[who], date: dayKeyFromYmd(n(2)) }); }
  await db.schedule.create({ data: { companyId, employeeId: emp.planned, date: dayKeyFromYmd(n(10)), status: "SCHEDULED", expectedStart: new Date("2026-11-10T07:00:00Z"), expectedEnd: new Date("2026-11-10T15:00:00Z") } });
  await db.publicHoliday.create({ data: { companyId, date: dayKeyFromYmd(n(17)), name: "Holiday" } });
  await db.payrollProfile.create({ data: { companyId, employeeId: emp.flex, baseSalary: 3000, salaryType: "MONTHLY" } });
});
afterAll(async () => {
  vi.useRealTimers();
  await db.auditLog.deleteMany({ where: { companyId } });
  await db.tenant.delete({ where: { id: companyId } });
  await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("days nobody clocked in", () => {
  it("are absences without a schedule, but not on holidays, fixed rest days, planned weeks, before the first punch or for exempt staff", async () => {
    await recordAbsences(companyId, { now: true });
    const working = Array.from({ length: 27 }, (_, i) => i + 3).filter((d) => d !== 17);
    expect(await absent("flex")).toEqual(working);
    expect(await absent("fixed")).toEqual(working.filter((d) => ![6, 13, 20, 27].includes(d)));
    // Sat 7 – Fri 13 has a shift, so only the shift itself was missed.
    expect(await absent("planned")).toEqual(working.filter((d) => d < 7 || d > 13 || d === 10));
    expect(await absent("never")).toEqual([]);
    expect(await absent("exempt")).toEqual([]);
    // Again, and hourly in between: nothing doubles.
    await recordAbsences(companyId, { now: true });
    expect((await recordAbsences(companyId)).marked).toBe(0);
    expect(await absent("flex")).toEqual(working);
  });

  it("recalculating keeps an absence, and approved leave", async () => {
    await recalculateAttendanceDay({ employeeId: emp.flex, date: dayKeyFromYmd(n(4)) });
    expect(await absent("flex")).toContain(4);
  });
});

describe("a manager decides", () => {
  it("weekly rest up to the month's four Fridays, and it can be taken back", async () => {
    expect(errors(await settle("flex", [5, 9, 12, 19, 23], { mode: "DAY_OFF" }))).toEqual(["ok", "ok", "ok", "ok", "NO_REST_LEFT"]);
    expect(await absent("flex")).not.toContain(19);
    await recordAbsences(companyId, { now: true });
    await recalculateAttendanceDay({ employeeId: emp.flex, date: dayKeyFromYmd(n(5)) });
    expect(await absent("flex")).not.toContain(5);
    expect(errors(await settle("flex", [19], { mode: "UNDO_DAY_OFF" }))).toEqual(["ok"]);
    expect(await absent("flex")).toContain(19);
    const detail = await closingDetail(owner, await managerScopes(owner), emp.flex, 2026, 11);
    expect(detail?.rest).toMatchObject({ limit: 4, used: 3, left: 1, fixed: false });
    expect(detail?.restDays).toEqual([n(5), n(9), n(12)]);
  });

  it("a fixed Friday leaves nothing to move, until they work on one", async () => {
    expect(errors(await settle("fixed", [8], { mode: "DAY_OFF" }))).toEqual(["NO_REST_LEFT"]);
    await punch("fixed", "2026-11-06T08:00:00Z");
    await recalculateAttendanceDay({ employeeId: emp.fixed, date: dayKeyFromYmd(n(6)) });
    expect(errors(await settle("fixed", [8, 9], { mode: "DAY_OFF" }))).toEqual(["ok", "NO_REST_LEFT"]);
  });

  it("present and mission record the hours, overnight included", async () => {
    expect(errors(await settle("flex", [24], { mode: "PRESENT", clockIn: "09:00", clockOut: "17:30", reason: "phone broke", mission: false }))).toEqual(["ok"]);
    expect(errors(await settle("flex", [25], { mode: "PRESENT", clockIn: "20:00", clockOut: "04:00", reason: "supplier visit", mission: true }))).toEqual(["ok"]);
    const days = await db.attendanceDay.findMany({ where: { employeeId: emp.flex, date: { in: [n(24), n(25)].map(dayKeyFromYmd) } }, orderBy: { date: "asc" } });
    expect(days.map((d) => d.workedMinutes)).toEqual([510, 480]);
    expect(await db.missionRequest.count({ where: { employeeId: emp.flex, status: "APPROVED" } })).toBe(1);
    expect(errors(await settle("flex", [24], { mode: "PRESENT", clockIn: "09:00", clockOut: "17:30", reason: "again", mission: false }))).toEqual(["NOT_ABSENT"]);
    expect(errors(await settle("flex", [28], { mode: "PRESENT", clockIn: "05:00", clockOut: "23:00", reason: "too long", mission: false }))).toEqual(["TOO_LONG"]);
  });

  it("with permission loses the day only; without also takes the penalty", async () => {
    const rule = { id: "r", kind: "PENALTY" as const, trigger: "ABSENT" as const, minMinutes: 0, maxMinutes: null, fromOccurrence: 1, toOccurrence: null, amountType: "DAY_FRACTION" as const, value: 1, effectiveFrom: dayKeyFromYmd(n(1)), active: true };
    const total = async () => (await employeeRuleOutcome({ companyId, employeeId: emp.flex, year: 2026, month: 11, rules: [rule], dayPay: 100 })).deductions;
    const before = await total(), line = await calculatePayrollLine(emp.flex, companyId, 2026, 11);
    await settle("flex", [3, 4], { mode: "EXCUSED" });
    await settle("flex", [7], { mode: "UNEXCUSED" });
    expect(before - (await total())).toBe(200);
    // The salary itself loses the same days either way.
    expect((await calculatePayrollLine(emp.flex, companyId, 2026, 11)).absenceDeduction).toBe(line.absenceDeduction);
    expect(line.absenceDeduction).toBe((await absent("flex")).length * 100);
  });

  it("a directorate manager decides for their people only, and nobody after payroll is approved", async () => {
    const chief = { companyId, userId: user.chief, role: "EMPLOYEE", email: "c", employeeId: "" };
    expect(errors(await settle("flex", [10], { mode: "DAY_OFF" }, chief))).toEqual(["ok"]);
    expect(errors(await settle("planned", [10], { mode: "EXCUSED" }, chief))).toBe("OUT_OF_SCOPE");
    const run = await db.payrollRun.create({ data: { companyId, year: 2026, month: 11, status: "APPROVED" } });
    expect(errors(await settle("flex", [11], { mode: "EXCUSED" }))).toEqual(["PERIOD_CLOSED"]);
    await db.payrollRun.delete({ where: { id: run.id } });
  });
});
