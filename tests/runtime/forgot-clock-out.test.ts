/** "I forgot to clock out": the employee proposes a time, checked before it reaches the manager. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { findDayMissingClockOut, submitForgotClockOut } from "@/lib/attendance/forgot-clock-out";
import * as engine from "@/lib/attendance/engine";
import { decideClockFixRequest, resolveClockFix } from "@/lib/attendance/clock-fix-decisions";
import { dayKeyFromYmd, wallTime, zonedDateTime } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId = "";
let managerId = "";
let employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null; fullName: string; arabicName: string | null };
const ymd = "2026-12-21";
const now = zonedDateTime("2026-12-22", "00:40", "Africa/Cairo");
const base = () => ({ companyId, employee, requestedById: "u-test", actorEmail: "t@test", ymd, reason: "forgot", now });

beforeAll(async () => {
  companyId = (await db.tenant.create({ data: { name: "fco", slug: `fco-${suffix}`, ownerEmail: `o-${suffix}@t.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  const manager = await db.user.create({ data: { companyId, email: `manager-${suffix}@example.com`, name: "QA manager", passwordHash: "not-a-real-password", role: "COMPANY_OWNER", status: "ACTIVE" } });
  managerId = manager.id;
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo" } });
  const branch = await db.branch.create({ data: { companyId, name: "B", code: `F-${suffix}`, status: "ACTIVE" } });
  const e = await db.employee.create({ data: { companyId, employeeCode: `F-${suffix}`, fullName: "Cook", branchId: branch.id, status: "ACTIVE" } });
  employee = { id: e.id, userId: null, branchId: branch.id, departmentId: null, fullName: "Cook", arabicName: null };
  await db.attendanceDay.create({ data: { companyId, employeeId: e.id, branchId: branch.id, date: dayKeyFromYmd(ymd), status: "REST_DAY_WORK", actualClockIn: zonedDateTime(ymd, "19:37", "Africa/Cairo") } });
});

afterAll(async () => {
  if (companyId) {
    await db.punch.deleteMany({ where: { companyId } });
    await db.approvalRequest.deleteMany({ where: { companyId } });
    await db.auditLog.deleteMany({ where: { companyId } });
    await db.attendanceDay.deleteMany({ where: { companyId } });
    await db.employee.deleteMany({ where: { companyId } });
    await db.branch.deleteMany({ where: { companyId } });
    await db.companySettings.deleteMany({ where: { companyId } });
    await db.user.deleteMany({ where: { companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  await db.$disconnect();
});

describe("forgot clock-out request", () => {
  it("rejects times before the clock-in, in the future, or making a 16h+ shift", async () => {
    expect(await submitForgotClockOut({ ...base(), hm: "19:00", now: zonedDateTime("2026-12-23", "12:00", "Africa/Cairo") })).toEqual({ ok: false, code: "TOO_LONG" });
    expect(await submitForgotClockOut({ ...base(), hm: "01:30" })).toEqual({ ok: false, code: "TIME_IN_FUTURE" });
    expect(await submitForgotClockOut({ ...base(), hm: "25:00" })).toEqual({ ok: false, code: "INVALID_TIME" });
  });

  it("files one request for the day the employee left (after midnight counts as that shift)", async () => {
    const res = await submitForgotClockOut({ ...base(), hm: "23:30" });
    expect(res.ok).toBe(true);
    const req = await db.approvalRequest.findFirstOrThrow({ where: { companyId } });
    expect(req).toMatchObject({ type: "MANUAL_CLOCK_OUT", status: "PENDING", requestedData: JSON.stringify({ clockOut: "23:30" }) });
    expect(await submitForgotClockOut({ ...base(), hm: "23:45" })).toEqual({ ok: false, code: "ALREADY_REQUESTED" });
    // The fixture has a fixed clock-in date, while the lookup uses Date.now().
    // Exercise both sides of its actual seven-day window, independent of the
    // calendar date on which CI runs.
    const clock = vi.spyOn(Date, "now").mockReturnValue(now.getTime());
    try {
      const day = await findDayMissingClockOut(companyId, employee.id);
      expect(day).toMatchObject({ ymd, pendingRequestId: req.id });
      clock.mockReturnValue(zonedDateTime("2026-12-29", "00:40", "Africa/Cairo").getTime());
      expect(await findDayMissingClockOut(companyId, employee.id)).toBeNull();
    } finally { clock.mockRestore(); }
  });

  it("shows the manager the exact instant approving would record", async () => {
    const fix = await resolveClockFix({ companyId, timeZone: "Africa/Cairo", request: { type: "MANUAL_CLOCK_OUT", employeeId: employee.id, date: dayKeyFromYmd(ymd), requestedData: JSON.stringify({ clockOut: "07:24" }) } });
    // Clocked in 19:37, left 07:24: the next morning, 11h 47m later.
    expect(fix.at).toEqual(zonedDateTime("2026-12-22", "07:24", "Africa/Cairo"));
    expect((fix.at!.getTime() - fix.clockIn!.getTime()) / 60_000).toBe(11 * 60 + 47);
    expect(wallTime("07:24", "en-US")).toMatch(/7:24\sAM/);
    expect(wallTime("19:24", "en-US")).toMatch(/7:24\sPM/);
    expect(wallTime("bad", "ar-EG")).toBe("—");
  });
});

describe("atomic punch correction decisions", () => {
  const decision = (requestId: string, approve = true) => decideClockFixRequest({
    companyId, actor: { userId: managerId, role: "COMPANY_OWNER", email: `manager-${suffix}@example.com` },
    requestId, approve, notes: "QA review",
  });
  const request = (requestedData: string | null, date: Date | null = dayKeyFromYmd(ymd)) => db.approvalRequest.create({
    data: { companyId, employeeId: employee.id, branchId: employee.branchId, date, requestedData, requestedById: "u-test", type: "MANUAL_CLOCK_OUT", status: "PENDING" },
  });

  it("rejects missing date or time and malformed JSON without inventing a punch; allows rejection", async () => {
    for (const [data, date] of [[null, dayKeyFromYmd(ymd)], ["{", dayKeyFromYmd(ymd)], ["null", dayKeyFromYmd(ymd)], ['{"clockOut":"99:99"}', dayKeyFromYmd(ymd)], ['{"clockOut":"23:30"}', null]] as const) {
      const req = await request(data, date);
      expect((await resolveClockFix({ companyId, timeZone: "Africa/Cairo", request: req })).at).toBeNull();
      expect(await decision(req.id)).toEqual({ ok: false, error: "CLOCK_FIX_INVALID" });
      expect((await db.approvalRequest.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("PENDING");
      expect(await db.punch.count({ where: { companyId } })).toBe(0);
      expect(await decision(req.id, false)).toEqual({ ok: true });
    }
  });

  it("rolls back punch and approval if recalculation fails, then records exactly one correct overnight punch", async () => {
    await db.punch.create({ data: { companyId, employeeId: employee.id, branchId: employee.branchId, type: "CLOCK_IN", status: "ACCEPTED", timestamp: zonedDateTime(ymd, "19:37", "Africa/Cairo") } });
    const req = await request('{"clockOut":"07:24"}');
    const spy = vi.spyOn(engine, "recalculateAttendanceDay").mockRejectedValueOnce(new Error("QA injected recalc failure"));
    try {
      await expect(decision(req.id)).rejects.toThrow("QA injected recalc failure");
    } finally { spy.mockRestore(); }
    expect((await db.approvalRequest.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("PENDING");
    expect(await db.punch.count({ where: { companyId, type: "CLOCK_OUT" } })).toBe(0);
    const [left, right] = await Promise.all([decision(req.id), decision(req.id)]);
    expect([left, right].filter(x => x.ok)).toHaveLength(1);
    const punches = await db.punch.findMany({ where: { companyId, type: "CLOCK_OUT" } });
    expect(punches).toHaveLength(1);
    expect(punches[0]).toMatchObject({ timestamp: zonedDateTime("2026-12-22", "07:24", "Africa/Cairo"), recordedById: managerId });
    expect((await db.attendanceDay.findUniqueOrThrow({ where: { companyId_employeeId_date: { companyId, employeeId: employee.id, date: dayKeyFromYmd(ymd) } } })).actualClockOut).toEqual(punches[0].timestamp);
    const second = await request('{"clockOut":"08:00"}');
    expect(await decision(second.id)).toEqual({ ok: false, error: "CLOCK_FIX_ALREADY_RECORDED" });
    expect(await db.punch.count({ where: { companyId, type: "CLOCK_OUT" } })).toBe(1);
  });
});
