/**
 * Runtime tests — attendance work rules against a real database:
 * rest-day clock-in, missions (geofence waiver, mock still rejected),
 * managers clocking at any branch, a manager recording an employee's punch,
 * public holidays (no absence) and payroll with the company's own rates.
 *
 * Requires DATABASE_URL pointing to a throwaway test database with all
 * migrations applied.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { POST as mobileClock } from "@/app/api/mobile/clock/route";
import { GET as listMobileMissions, POST as postMobileMission } from "@/app/api/mobile/missions/route";
import { clockAction } from "@/app/(tenant)/clock/actions";
import { decideMissionAction } from "@/app/(tenant)/missions/actions";
import { recordEmployeePunchAction } from "@/app/(tenant)/live/actions";
import { createHolidayAction } from "@/app/(tenant)/settings/work-rules/actions";
import { createMobileSessionToken } from "@/lib/auth/session";
import { markAbsentForPastScheduledDays, recalculateAttendanceDay } from "@/lib/attendance/engine";
import { calculatePayrollLine } from "@/lib/hr/payroll";
import { addDaysYmd, dayKeyFromYmd, shiftInstants, tenantYmd, weekdayOfYmd } from "@/lib/time/tenant-time";
import { WEEKDAY_CODES, WEEKDAY_NUMBERS } from "@/lib/weekdays";

const SECRET = "battend-work-rules-runtime-secret-1234567890";
const PASSWORD_HASH_FIXTURE = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const CAIRO = "Africa/Cairo";
const db = new PrismaClient();
const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const mail = (name: string) => `${name}-${unique}@work-rules.test`;

// Two Cairo branches about 2.5 km apart.
const DOWNTOWN = { latitude: 30.0444, longitude: 31.2357 };
const ZAMALEK = { latitude: 30.0626, longitude: 31.2197 };

const todayYmd = tenantYmd(new Date(), CAIRO);
const todayCode = WEEKDAY_CODES.find((code) => WEEKDAY_NUMBERS[code] === weekdayOfYmd(todayYmd))!;

let planId: string;
let tenantId: string;
let ownerUserId: string;
let branchA: string;
let branchB: string;
let departmentId: string;
let strictPolicyId: string;
let openPolicyId: string;
let managerUserId: string;
let managerEmployeeId: string;
const emp: Record<string, { id: string; userId?: string; token?: string }> = {};

async function asWebUser(role: string, sub: string) {
  const value = await new SignJWT({ kind: "tenant", role, tenantId, sub, name: role, email: mail(sub) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn((name: string) => (name === "battend_session" ? { name, value } : undefined)),
    set: vi.fn(),
    delete: vi.fn(),
  } as any);
}

function mobile(url: string, token: string, body?: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function clockBody(type: "CLOCK_IN" | "CLOCK_OUT", at: { latitude: number; longitude: number }, extra: Record<string, unknown> = {}) {
  return { type, ...at, accuracyMeters: 8, idempotencyKey: crypto.randomUUID(), ...extra };
}

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

async function makeEmployee(key: string, data: Record<string, unknown>, login?: { role: string }) {
  const e = await db.employee.create({
    data: { companyId: tenantId, employeeCode: `WR-${key}-${unique}`, fullName: `Work Rules ${key}`, status: "ACTIVE", branchId: branchA, ...data },
  });
  emp[key] = { id: e.id };
  if (login) {
    const user = await db.user.create({
      data: { companyId: tenantId, email: mail(key), passwordHash: PASSWORD_HASH_FIXTURE, name: `Work Rules ${key}`, role: login.role as any, status: "ACTIVE", employeeId: e.id },
    });
    await db.employee.update({ where: { id: e.id }, data: { userId: user.id } });
    emp[key].userId = user.id;
    if (login.role === "EMPLOYEE") {
      emp[key].token = await createMobileSessionToken({ sub: user.id, kind: "tenant", role: "EMPLOYEE", tenantId, name: key, email: mail(key) });
    }
  }
  return emp[key];
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  planId = (await db.plan.create({
    data: { slug: `work-rules-${unique}`, name: "Work Rules Plan", priceMonthly: 1, priceAnnual: 10, maxBranches: 10, maxEmployees: 100, maxManagers: 20, maxKiosks: 10, isActive: true },
  })).id;
  tenantId = (await db.tenant.create({
    data: { name: "Work Rules Co", slug: `work-rules-${unique}`, ownerEmail: mail("owner"), ownerName: "Owner", ownerPhone: "+201000000123", status: "ACTIVE" },
  })).id;
  const now = new Date();
  await db.subscription.create({
    data: { tenantId, planId, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), monthlyAmount: 1, annualAmount: 10 },
  });
  await db.companySettings.create({
    data: {
      companyId: tenantId,
      timezone: CAIRO,
      requireApprovalOutsideGeofence: true,
      dayOvertimeRate: 1.5,
      nightOvertimeRate: 2,
      restDayWorkRate: 2.5,
      holidayWorkRate: 3,
      overtimeMinMinutes: 30,
    },
  });
  ownerUserId = (await db.user.create({
    data: { companyId: tenantId, email: mail("owner"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Owner", role: "COMPANY_OWNER", status: "ACTIVE" },
  })).id;
  branchA = (await db.branch.create({ data: { companyId: tenantId, name: "Downtown", code: `A-${unique}`, ...DOWNTOWN, geofenceRadius: 150, status: "ACTIVE" } })).id;
  branchB = (await db.branch.create({ data: { companyId: tenantId, name: "Zamalek", code: `B-${unique}`, ...ZAMALEK, geofenceRadius: 150, status: "ACTIVE" } })).id;
  departmentId = (await db.department.create({ data: { companyId: tenantId, name: `Head office ${unique}`, allowClockOnDaysOff: true } })).id;
  strictPolicyId = (await db.shiftPolicy.create({
    data: { companyId: tenantId, name: "Office 9-5", startTime: "09:00", endTime: "17:00", weekendDays: "FRIDAY,SATURDAY", allowNoScheduleClockIn: false },
  })).id;
  openPolicyId = (await db.shiftPolicy.create({
    data: { companyId: tenantId, name: "Flexible", startTime: "09:00", endTime: "17:00", weekendDays: "", allowNoScheduleClockIn: true },
  })).id;

  // Today is this employee's own weekly day off.
  await makeEmployee("rest", { departmentId, weeklyDaysOff: todayCode, defaultShiftPolicyId: strictPolicyId }, { role: "EMPLOYEE" });
  // A working day (no days off), no schedule, strict policy.
  await makeEmployee("workday", { departmentId, weeklyDaysOff: "", defaultShiftPolicyId: strictPolicyId }, { role: "EMPLOYEE" });
  await makeEmployee("mission", { weeklyDaysOff: "", defaultShiftPolicyId: openPolicyId }, { role: "EMPLOYEE" });
  await makeEmployee("regular", { weeklyDaysOff: "", defaultShiftPolicyId: openPolicyId }, { role: "EMPLOYEE" });

  const manager = await makeEmployee("manager", { weeklyDaysOff: "", defaultShiftPolicyId: openPolicyId }, { role: "BRANCH_MANAGER" });
  managerUserId = manager.userId!;
  managerEmployeeId = manager.id;
  await db.branch.update({ where: { id: branchA }, data: { managerId: managerUserId } });

  await makeEmployee("covered", { weeklyDaysOff: "", defaultShiftPolicyId: openPolicyId });
  await makeEmployee("otherBranch", { branchId: branchB, weeklyDaysOff: "", defaultShiftPolicyId: openPolicyId });
  await makeEmployee("holiday", { weeklyDaysOff: "" });
  await makeEmployee("payroll", { weeklyDaysOff: "" });
});

afterAll(async () => {
  if (tenantId) {
    await db.auditLog.deleteMany({ where: { companyId: tenantId } });
    await db.approvalRequest.deleteMany({ where: { companyId: tenantId } });
    await db.punch.deleteMany({ where: { companyId: tenantId } });
    await db.missionRequest.deleteMany({ where: { companyId: tenantId } });
    await db.attendanceDay.deleteMany({ where: { companyId: tenantId } });
    await db.schedule.deleteMany({ where: { companyId: tenantId } });
    await db.payrollProfile.deleteMany({ where: { companyId: tenantId } });
    await db.user.deleteMany({ where: { companyId: tenantId } });
    await db.employee.deleteMany({ where: { companyId: tenantId } });
    await db.tenant.delete({ where: { id: tenantId } });
  }
  if (planId) await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("rest-day attendance", () => {
  it("records a day-off clock-in and clock-out as rest-day work, never absent", async () => {
    const token = emp.rest.token!;
    const clockIn = await mobileClock(mobile("/api/mobile/clock", token, clockBody("CLOCK_IN", DOWNTOWN)));
    expect(clockIn.status).toBe(201);
    const inBody = await clockIn.json();
    expect(inBody).toMatchObject({ status: "ACCEPTED", dayType: "DAY_OFF", restDayWork: true, branchId: branchA });

    const clockOut = await mobileClock(mobile("/api/mobile/clock", token, clockBody("CLOCK_OUT", DOWNTOWN)));
    expect(clockOut.status).toBe(201);

    const day = await db.attendanceDay.findFirstOrThrow({ where: { companyId: tenantId, employeeId: emp.rest.id } });
    expect(day.status).toBe("REST_DAY_WORK");
    expect(day.overtimeMinutes).toBe(0);
  });

  it("records a working day without a schedule as no shift", async () => {
    const workday = await mobileClock(mobile("/api/mobile/clock", emp.workday.token!, clockBody("CLOCK_IN", DOWNTOWN)));
    expect(workday.status).toBe(201);
    expect((await db.attendanceDay.findFirstOrThrow({ where: { employeeId: emp.workday.id } })).status).toBe("NO_SCHEDULE");
  });

  it("refuses a day off when the department turns it off", async () => {
    await db.department.update({ where: { id: departmentId }, data: { allowClockOnDaysOff: false } });
    try {
      const refused = await mobileClock(mobile("/api/mobile/clock", emp.rest.token!, clockBody("CLOCK_IN", DOWNTOWN)));
      expect(refused.status).toBe(422);
      expect(await refused.json()).toMatchObject({ error: "NO_SCHEDULE", dayType: "DAY_OFF" });
    } finally {
      await db.department.update({ where: { id: departmentId }, data: { allowClockOnDaysOff: true } });
    }
  });
});

describe("missions", () => {
  it("without a mission, a punch more than 1 km away is rejected and suggests a mission", async () => {
    const res = await mobileClock(mobile("/api/mobile/clock", emp.mission.token!, clockBody("CLOCK_IN", ZAMALEK)));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("REJECTED");
    expect(body.insideGeofence).toBe(false);
    expect(body).toMatchObject({ code: "OUTSIDE_WORK_AREA", suggestedAction: "REQUEST_MISSION" });
  });

  it("an approved mission accepts the outside punch; a mocked location is still rejected", async () => {
    const requested = await postMobileMission(mobile("/api/mobile/missions", emp.mission.token!, { reason: "Supplier visit in Zamalek", location: "Zamalek" }));
    expect(requested.status).toBe(201);
    const { mission } = await requested.json();
    expect(mission).toMatchObject({ status: "PENDING", date: todayYmd, endDate: null });

    // The employee can't approve it; the owner can.
    await asWebUser("EMPLOYEE", emp.mission.userId!);
    expect(await decideMissionAction(mission.id, { ok: false }, form({ decision: "APPROVED" }))).toMatchObject({ ok: false });
    await asWebUser("COMPANY_OWNER", ownerUserId);
    expect(await decideMissionAction(mission.id, { ok: false }, form({ decision: "APPROVED" }))).toEqual({ ok: true });

    const listed = await (await listMobileMissions(mobile("/api/mobile/missions", emp.mission.token!))).json();
    expect(listed.approvedMissionToday).toBe(mission.id);

    const mocked = await mobileClock(mobile("/api/mobile/clock", emp.mission.token!, clockBody("CLOCK_IN", ZAMALEK, { locationSignals: { isMocked: true } })));
    expect((await mocked.json()).status).toBe("REJECTED");

    const accepted = await mobileClock(mobile("/api/mobile/clock", emp.mission.token!, clockBody("CLOCK_IN", ZAMALEK)));
    const body = await accepted.json();
    expect(body).toMatchObject({ status: "ACCEPTED", insideGeofence: false, missionId: mission.id, approvalRequired: false });
    expect(body.code).toBeUndefined();
    const punch = await db.punch.findUniqueOrThrow({ where: { id: body.id } });
    expect(punch).toMatchObject({ missionId: mission.id, status: "ACCEPTED", latitude: ZAMALEK.latitude, longitude: ZAMALEK.longitude });
  });
});

describe("clocking at another branch", () => {
  it("a regular employee at another branch, without a mission, is rejected as before", async () => {
    await asWebUser("EMPLOYEE", emp.regular.userId!);
    const result = await clockAction({}, form({ employeeId: emp.regular.id, type: "CLOCK_IN", latitude: String(ZAMALEK.latitude), longitude: String(ZAMALEK.longitude), source: "MOBILE_WEB" }));
    expect(result).toMatchObject({ ok: true, status: "REJECTED", insideGeofence: false, atOtherBranch: false });
  });

  it("a branch manager is checked against the nearest branch and accepted there", async () => {
    await asWebUser("BRANCH_MANAGER", managerUserId);
    const result = await clockAction({}, form({ employeeId: managerEmployeeId, type: "CLOCK_IN", latitude: String(ZAMALEK.latitude), longitude: String(ZAMALEK.longitude), source: "MOBILE_WEB" }));
    expect(result).toMatchObject({ ok: true, status: "ACCEPTED", insideGeofence: true, atOtherBranch: true });
    const punch = await db.punch.findUniqueOrThrow({ where: { id: (result as { punchId: string }).punchId } });
    expect(punch.branchId).toBe(branchB);
  });
});

describe("manager records an employee's punch", () => {
  it("records a clock-in for a team member at another branch", async () => {
    await asWebUser("BRANCH_MANAGER", managerUserId);
    const result = await recordEmployeePunchAction({ ok: false }, form({ employeeId: emp.covered.id, branchId: branchB, type: "CLOCK_IN", reason: "Covering Zamalek" }));
    expect(result).toEqual({ ok: true, type: "CLOCK_IN" });
    const punch = await db.punch.findFirstOrThrow({ where: { companyId: tenantId, employeeId: emp.covered.id } });
    expect(punch).toMatchObject({ source: "MANAGER", status: "ACCEPTED", branchId: branchB, recordedById: managerUserId });
    const audit = await db.auditLog.findFirstOrThrow({ where: { companyId: tenantId, action: "ATTENDANCE_RECORDED_BY_MANAGER", entityId: punch.id } });
    expect(audit.actorId).toBe(managerUserId);
    expect(audit.reason).toBe("Covering Zamalek");
    const day = await db.attendanceDay.findFirst({ where: { companyId: tenantId, employeeId: emp.covered.id } });
    expect(day?.actualClockIn?.getTime()).toBe(punch.timestamp.getTime());
  });

  it("refuses an earlier time without a reason, the manager's own record, and employees outside their scope", async () => {
    await asWebUser("BRANCH_MANAGER", managerUserId);
    const earlier = new Date(Date.now() - 2 * 3_600_000);
    const at = `${tenantYmd(earlier, CAIRO)}T${new Intl.DateTimeFormat("en-GB", { timeZone: CAIRO, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(earlier)}`;
    expect(await recordEmployeePunchAction({ ok: false }, form({ employeeId: emp.covered.id, branchId: branchA, type: "CLOCK_OUT", at })))
      .toMatchObject({ ok: false, errorCode: "REASON_REQUIRED" });
    expect(await recordEmployeePunchAction({ ok: false }, form({ employeeId: managerEmployeeId, branchId: branchA, type: "CLOCK_OUT", reason: "self" })))
      .toMatchObject({ ok: false, errorCode: "SELF" });
    expect(await recordEmployeePunchAction({ ok: false }, form({ employeeId: emp.otherBranch.id, branchId: branchA, type: "CLOCK_IN", reason: "not mine" })))
      .toMatchObject({ ok: false, errorCode: "FORBIDDEN" });
    expect(await db.punch.count({ where: { companyId: tenantId, employeeId: emp.otherBranch.id } })).toBe(0);
  });
});

describe("public holidays", () => {
  it("a holiday is never marked absent; an ordinary missed shift still is", async () => {
    const yesterday = addDaysYmd(todayYmd, -1);
    const twoDaysAgo = addDaysYmd(todayYmd, -2);
    for (const ymd of [yesterday, twoDaysAgo]) {
      await db.schedule.create({
        data: { companyId: tenantId, employeeId: emp.holiday.id, branchId: branchA, date: dayKeyFromYmd(ymd), shiftPolicyId: strictPolicyId, ...shiftInstants(ymd, "09:00", "17:00", CAIRO), status: "SCHEDULED" },
      });
    }
    await asWebUser("COMPANY_OWNER", ownerUserId);
    expect(await createHolidayAction({ ok: false }, form({ date: yesterday, name: "Test Holiday", nameAr: "عطلة اختبار", paid: "true" }))).toEqual({ ok: true });

    await markAbsentForPastScheduledDays({ companyId: tenantId, daysBack: 2 });
    const holiday = await db.attendanceDay.findUnique({ where: { companyId_employeeId_date: { companyId: tenantId, employeeId: emp.holiday.id, date: dayKeyFromYmd(yesterday) } } });
    const ordinary = await db.attendanceDay.findUnique({ where: { companyId_employeeId_date: { companyId: tenantId, employeeId: emp.holiday.id, date: dayKeyFromYmd(twoDaysAgo) } } });
    expect(holiday?.status ?? "NOT_MARKED").not.toBe("ABSENT");
    expect(ordinary?.status).toBe("ABSENT");

    const recalculated = await recalculateAttendanceDay({ employeeId: emp.holiday.id, date: dayKeyFromYmd(yesterday), timeZone: CAIRO });
    expect(recalculated.status).toBe("HOLIDAY");
  });
});

describe("payroll with the company's own rates", () => {
  // November 2026: a 7,200 EGP monthly salary is 30 EGP an hour (7200 / 30 / 8).
  const day = (ymd: string, data: Record<string, unknown>) => db.attendanceDay.create({
    data: { companyId: tenantId, employeeId: emp.payroll.id, branchId: branchA, date: dayKeyFromYmd(ymd), ...data } as any,
  });

  beforeAll(async () => {
    await db.payrollProfile.create({
      data: { companyId: tenantId, employeeId: emp.payroll.id, baseSalary: 7200, salaryType: "MONTHLY", statutoryEnabled: true, insuranceEnrolled: false, active: true },
    });
    // 2h overtime ending 17:00 Cairo: daytime tier.
    await day("2026-11-02", { status: "OVERTIME", workedMinutes: 600, overtimeMinutes: 120, scheduledEnd: new Date("2026-11-02T13:00:00Z"), actualClockOut: new Date("2026-11-02T15:00:00Z") });
    // 20 minutes extra: under the 30-minute minimum, not overtime.
    await day("2026-11-03", { status: "OVERTIME", workedMinutes: 500, overtimeMinutes: 20, scheduledEnd: new Date("2026-11-03T13:00:00Z") });
    await day("2026-11-06", { status: "REST_DAY_WORK", workedMinutes: 480 });
    await day("2026-11-10", { status: "HOLIDAY_WORK", workedMinutes: 240 });
  });

  it("pays overtime, rest-day and holiday work at the company's rates", async () => {
    const line = await calculatePayrollLine(emp.payroll.id, tenantId, 2026, 11);
    // overtime 2h x 30 x 1.5 = 90; rest day 8h x 30 x 2.5 = 600; holiday 4h x 30 x 3 = 360.
    expect(line.basePay).toBe(7200);
    expect(line.overtimePay).toBe(90 + 600 + 360);
    expect(line.summary.overtimeHours).toBe(2);
    expect(line.summary.restDayWorkDays).toBe(1);
    expect(line.summary.holidayWorkDays).toBe(1);
    expect(line.notes).toContain("not counted");
  });

  it("a compensatory day off replaces the holiday premium", async () => {
    await db.companySettings.update({ where: { companyId: tenantId }, data: { holidayCompensation: "COMP_DAY" } });
    try {
      const line = await calculatePayrollLine(emp.payroll.id, tenantId, 2026, 11);
      expect(line.overtimePay).toBe(90 + 600);
      expect(line.notes).toContain("compensatory");
    } finally {
      await db.companySettings.update({ where: { companyId: tenantId }, data: { holidayCompensation: "NONE" } });
    }
  });
});
