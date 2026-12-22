/** "I forgot to clock out": the employee proposes a time, checked before it reaches the manager. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { findDayMissingClockOut, submitForgotClockOut } from "@/lib/attendance/forgot-clock-out";
import { resolveClockFix } from "@/lib/attendance/clock-fix-decisions";
import { dayKeyFromYmd, wallTime, zonedDateTime } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId = "";
let employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null; fullName: string; arabicName: string | null };
const ymd = "2026-12-21";
const now = zonedDateTime("2026-12-22", "00:40", "Africa/Cairo");
const base = () => ({ companyId, employee, requestedById: "u-test", actorEmail: "t@test", ymd, reason: "forgot", now });

beforeAll(async () => {
  companyId = (await db.tenant.create({ data: { name: "fco", slug: `fco-${suffix}`, ownerEmail: `o-${suffix}@t.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo" } });
  const branch = await db.branch.create({ data: { companyId, name: "B", code: `F-${suffix}`, status: "ACTIVE" } });
  const e = await db.employee.create({ data: { companyId, employeeCode: `F-${suffix}`, fullName: "Cook", branchId: branch.id, status: "ACTIVE" } });
  employee = { id: e.id, userId: null, branchId: branch.id, departmentId: null, fullName: "Cook", arabicName: null };
  await db.attendanceDay.create({ data: { companyId, employeeId: e.id, branchId: branch.id, date: dayKeyFromYmd(ymd), status: "REST_DAY_WORK", actualClockIn: zonedDateTime(ymd, "19:37", "Africa/Cairo") } });
});

afterAll(async () => {
  if (companyId) {
    await db.approvalRequest.deleteMany({ where: { companyId } });
    await db.auditLog.deleteMany({ where: { companyId } });
    await db.attendanceDay.deleteMany({ where: { companyId } });
    await db.employee.deleteMany({ where: { companyId } });
    await db.branch.deleteMany({ where: { companyId } });
    await db.companySettings.deleteMany({ where: { companyId } });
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
    const day = await findDayMissingClockOut(companyId, employee.id);
    expect(day).toMatchObject({ ymd, pendingRequestId: req.id });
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
