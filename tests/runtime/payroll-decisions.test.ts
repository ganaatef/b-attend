/** Runtime tests: unscheduled days of daily staff are paid, a missing clock-out holds the approval, and leave over worked days is confirmed. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { approveLeaveRequestAction, approvePayrollRunAction, createPayrollRunAction, movePayrollRunToReviewAction, recalculatePayrollRunAction } from "@/app/(tenant)/hr/actions";
import { decideRequestAction, submitRequestAction } from "@/app/(tenant)/approvals/actions";
import { settleAbsencesAction } from "@/app/(tenant)/attendance/absences/actions";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { ensureDefaultLeaveTypes } from "@/lib/hr/leave-balances";
import { managerDecide, managerInboxPage, managerScopes } from "@/lib/mobile/manager";
import { payrollApprovalBlockers } from "@/lib/hr/payroll-approval";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId = "", ownerId = "", dailyId = "", hourlyId = "", monthlyId = "", runId = "", leaveTypeId = "";
const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };
const line = (employeeId: string) => db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: runId, employeeId } });
const actor = () => ({ companyId, userId: ownerId, role: "COMPANY_OWNER", email: "o@d.test", employeeId: "" });

async function punches(employeeId: string, ymd: string, out = true) {
  await db.punch.createMany({ data: [["CLOCK_IN", "07:00"], ...(out ? [["CLOCK_OUT", "15:00"]] : [])].map(([type, at]) => ({ companyId, employeeId, type: type as "CLOCK_IN", timestamp: new Date(`${ymd}T${at}:00Z`), status: "ACCEPTED" as const, insideGeofence: true, source: "MOBILE_WEB" as const })) });
  await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd(ymd), timeZone: "Africa/Cairo" });
}
const leave = (employeeId: string, from: string, to: string) => db.leaveRequest.create({ data: { companyId, employeeId, leaveTypeId, startDate: dayKeyFromYmd(from), endDate: dayKeyFromYmd(to), daysCount: 2, status: "PENDING", requestedById: ownerId } });

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const plan = await db.plan.findUniqueOrThrow({ where: { slug: SEAT_PLAN_SLUG } });
  companyId = (await db.tenant.create({ data: { name: "decide", slug: `decide-${suffix}`, ownerEmail: `o-${suffix}@d.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo" } });
  await db.subscription.create({ data: { tenantId: companyId, planId: plan.id, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000), monthlyAmount: 100, annualAmount: 0, seats: 10 } });
  ownerId = (await db.user.create({ data: { companyId, email: `o-${suffix}@d.test`, passwordHash: "x", name: "Owner", role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  const add = async (code: string, salaryType: "DAILY" | "HOURLY" | "MONTHLY", rates: object) => {
    const id = (await db.employee.create({ data: { companyId, employeeCode: code, fullName: code, status: "ACTIVE" } })).id;
    await db.payrollProfile.create({ data: { companyId, employeeId: id, baseSalary: 6000, salaryType, ...rates } });
    return id;
  };
  dailyId = await add("DAY", "DAILY", { dailyRate: 300 });
  hourlyId = await add("HOUR", "HOURLY", { hourlyRate: 50 });
  monthlyId = await add("MONTH", "MONTHLY", {});
  await ensureDefaultLeaveTypes(companyId);
  leaveTypeId = (await db.leaveType.findFirstOrThrow({ where: { companyId, code: "UNPAID" } })).id;
  const value = await new SignJWT({ kind: "tenant", role: "COMPANY_OWNER", tenantId: companyId, sub: ownerId, name: "O", email: `o-${suffix}@d.test` })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({ get: (name: string) => (name === "battend_session" ? { name, value } : undefined), set: vi.fn(), delete: vi.fn() } as never);

  await punches(dailyId, "2026-03-02"); await punches(dailyId, "2026-03-03"); await punches(dailyId, "2026-03-04", false);
  await punches(hourlyId, "2026-03-02");
  await punches(monthlyId, "2026-03-02", false);
});
afterAll(async () => { await db.$disconnect(); });

describe("payroll of daily and hourly staff", () => {
  it("pays a daily employee for days worked without a schedule", async () => {
    const run = await createPayrollRunAction({}, form({ month: "3", year: "2026" })) as { id: string };
    runId = run.id;
    expect(await db.attendanceDay.count({ where: { employeeId: dailyId, status: "NO_SCHEDULE" } })).toBe(3);
    expect(await line(dailyId)).toMatchObject({ presentDays: 2, baseSalary: 600 });
    expect(await line(hourlyId)).toMatchObject({ workedHours: 8, baseSalary: 400 });
  });

  it("holds the approval until the clock-out is set and the run recalculated", async () => {
    expect(await movePayrollRunToReviewAction(runId)).toMatchObject({ ok: true });
    const run = await db.payrollRun.findUniqueOrThrow({ where: { id: runId } });
    // The monthly employee's open day does not hold it.
    expect((await payrollApprovalBlockers(run)).missingClockOut).toEqual([{ employeeId: dailyId, days: ["2026-03-04"] }]);
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false });

    const set = (clockOut: string) => settleAbsencesAction(dailyId, ["2026-03-04"], { mode: "CLOCK_OUT", clockOut, reason: "Forgot" });
    expect(await set("08:59")).toMatchObject({ done: 0, failed: ["TOO_LONG"] });
    const both = await Promise.all([set("17:00"), set("17:30")]);
    expect(both.map((r) => (r.ok ? r.done : -1)).sort()).toEqual([0, 1]);
    expect(await db.punch.count({ where: { employeeId: dailyId, type: "CLOCK_OUT", recordedById: ownerId } })).toBe(1);

    // Monthly salary may still change through absence/late/OT, even though
    // a missing clock-out alone only blocks daily/hourly pay.
    await db.attendanceDay.create({ data: { companyId, employeeId: monthlyId, date: dayKeyFromYmd("2026-03-05"), status: "ABSENT" } });
    expect(await payrollApprovalBlockers(run)).toEqual({ missingClockOut: [], outdated: [dailyId, monthlyId].sort() });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false });
    expect(await recalculatePayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await line(dailyId)).toMatchObject({ presentDays: 3, baseSalary: 900 });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await set("17:00")).toMatchObject({ failed: ["PERIOD_CLOSED"] });
  });
});

it("keeps a day known only from its record as worked", async () => {
  await db.attendanceDay.create({ data: { companyId, employeeId: hourlyId, date: dayKeyFromYmd("2026-04-08"), status: "MISSING_CLOCK_OUT", actualClockIn: new Date("2026-04-08T07:00:00Z") } });
  expect(await settleAbsencesAction(hourlyId, ["2026-04-08"], { mode: "CLOCK_OUT", clockOut: "17:00", reason: "Forgot" })).toMatchObject({ done: 1 });
  expect(await db.attendanceDay.findFirstOrThrow({ where: { employeeId: hourlyId, date: dayKeyFromYmd("2026-04-08") } })).toMatchObject({ workedMinutes: 480 });
});

describe("leave over worked days", () => {
  it("is refused until the manager confirms, and changes nothing before", async () => {
    await punches(monthlyId, "2026-04-06");
    const request = await leave(monthlyId, "2026-04-06", "2026-04-07");
    const { items } = await managerInboxPage(actor(), await managerScopes(actor()));
    expect(items.find((i) => i.id === request.id)?.workedDays).toEqual(["2026-04-06"]);
    expect(await managerDecide(actor(), { kind: "LEAVE", id: request.id, approve: true })).toEqual({ ok: false, error: "WORKED_DURING_LEAVE" });
    expect(await approveLeaveRequestAction(request.id)).toMatchObject({ ok: false });
    expect((await db.attendanceDay.findFirstOrThrow({ where: { employeeId: monthlyId, date: dayKeyFromYmd("2026-04-06") } })).status).toBe("NO_SCHEDULE");
    expect(await managerDecide(actor(), { kind: "LEAVE", id: request.id, approve: true, workedConfirmed: true })).toEqual({ ok: true });
    expect((await db.attendanceDay.findFirstOrThrow({ where: { employeeId: monthlyId, date: dayKeyFromYmd("2026-04-06") } })).status).toBe("LEAVE");
  });

  it("is approved at once when nobody worked", async () => {
    const request = await leave(monthlyId, "2026-04-13", "2026-04-14");
    expect(await approveLeaveRequestAction(request.id)).toMatchObject({ ok: true });
  });

  it("keeps approved payroll's attendance and new leave unchanged", async () => {
    const request = await leave(monthlyId, "2026-03-15", "2026-03-16");
    expect(await approveLeaveRequestAction(request.id, true)).toMatchObject({ ok: false, error: "Payroll for these dates is approved or locked. Ask payroll to review it before changing attendance" });
    expect((await db.leaveRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe("PENDING");
    expect(await createLeaveRequest({ companyId, employeeId: monthlyId, leaveTypeId, startYmd: "2026-03-17", endYmd: "2026-03-18", requestedById: ownerId })).toMatchObject({ ok: false, code: "PERIOD_CLOSED" });
    expect(await db.attendanceDay.count({ where: { companyId, employeeId: monthlyId, date: { gte: dayKeyFromYmd("2026-03-15"), lte: dayKeyFromYmd("2026-03-18") }, status: "LEAVE" } })).toBe(0);
  });

  it("does not approve an old untyped leave or create a new one without validating its balance/type", async () => {
    await punches(monthlyId, "2026-04-21");
    const request = await db.approvalRequest.create({ data: { companyId, employeeId: monthlyId, type: "LEAVE_REQUEST", status: "PENDING", reason: "Family", date: dayKeyFromYmd("2026-04-20"), requestedData: JSON.stringify({ dateTo: "2026-04-21" }), requestedById: "someone" } });
    const decide = (extra: Record<string, string> = {}) => decideRequestAction(null, form({ requestId: request.id, decision: "APPROVED", ...extra }));
    expect(await decide()).toMatchObject({ ok: false, errorCode: "LEGACY_LEAVE_UNTYPED" });
    expect(await decide({ workedConfirmed: "true" })).toMatchObject({ ok: false, errorCode: "LEGACY_LEAVE_UNTYPED" });
    expect((await db.approvalRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe("PENDING");
    expect((await db.attendanceDay.findFirstOrThrow({ where: { employeeId: monthlyId, date: dayKeyFromYmd("2026-04-21") } })).status).not.toBe("LEAVE");
    expect(await submitRequestAction(null, form({ type: "LEAVE_REQUEST", employeeId: monthlyId, date: "2026-04-22", reason: "QA old leave" }))).toMatchObject({ ok: false, error: "Use My Leave to choose the leave type and dates" });
    expect(await decideRequestAction(null, form({requestId: request.id, decision: "REJECTED", managerNotes: "Use typed leave"}))).toMatchObject({ ok: true });
  });
});
