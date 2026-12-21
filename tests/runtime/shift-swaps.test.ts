/**
 * Shift swaps on synthetic data: cover and exchange, colleague answer,
 * manager approval within branch scope, and the safety checks.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { cancelShiftSwap, createShiftSwap, decideShiftSwap, respondToShiftSwap } from "@/lib/schedules/shift-swaps";
import { dayKeyFromYmd, shiftInstants } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const TZ = "Africa/Cairo";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const NOW = new Date("2026-06-01T06:00:00Z");
let companyId: string;
let branchA: string;
let branchB: string;
const emp: Record<string, { id: string; userId: string }> = {};
let managerA: string;
let managerB: string;

async function scheduleFor(name: string, ymd: string, start = "09:00", end = "17:00", branchId = branchA) {
  const { expectedStart, expectedEnd } = shiftInstants(ymd, start, end, TZ);
  return db.schedule.create({ data: { companyId, employeeId: emp[name].id, branchId, date: dayKeyFromYmd(ymd), expectedStart, expectedEnd } });
}
const actor = (userId: string, role = "BRANCH_MANAGER") => ({ userId, role, email: "m@swap.test" });

beforeAll(async () => {
  companyId = (await db.tenant.create({ data: { name: "swap", slug: `swap-${suffix}`, ownerEmail: `o-${suffix}@swap.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  branchA = (await db.branch.create({ data: { companyId, name: "A", code: `SA-${suffix}`, status: "ACTIVE" } })).id;
  branchB = (await db.branch.create({ data: { companyId, name: "B", code: `SB-${suffix}`, status: "ACTIVE" } })).id;
  for (const [name, branchId] of [["mona", branchA], ["ali", branchA], ["sara", branchA], ["omar", branchB]] as const) {
    const e = await db.employee.create({ data: { companyId, employeeCode: `${name}-${suffix}`, fullName: name, branchId, status: "ACTIVE" } });
    const u = await db.user.create({ data: { companyId, name, email: `${name}-${suffix}@swap.test`, passwordHash: HASH, role: "EMPLOYEE", status: "ACTIVE", employeeId: e.id } });
    emp[name] = { id: e.id, userId: u.id };
  }
  managerA = (await db.user.create({ data: { companyId, name: "mA", email: `ma-${suffix}@swap.test`, passwordHash: HASH, role: "BRANCH_MANAGER", status: "ACTIVE" } })).id;
  managerB = (await db.user.create({ data: { companyId, name: "mB", email: `mb-${suffix}@swap.test`, passwordHash: HASH, role: "BRANCH_MANAGER", status: "ACTIVE" } })).id;
  await db.branch.update({ where: { id: branchA }, data: { managerId: managerA } });
  await db.branch.update({ where: { id: branchB }, data: { managerId: managerB } });
});

afterAll(async () => {
  if (companyId) {
    for (const model of ["notification", "auditLog", "shiftSwapRequest", "punch", "schedule", "user", "employee", "branch"] as const) {
      await (db[model] as unknown as { deleteMany: (a: object) => Promise<unknown> }).deleteMany({ where: { companyId } });
    }
    await db.tenant.delete({ where: { id: companyId } });
  }
  await db.$disconnect();
});

describe("shift swaps", () => {
  it("cover: Ali takes Mona's shift after he accepts and the branch manager approves", async () => {
    const shift = await scheduleFor("mona", "2026-06-03");
    const created = await createShiftSwap({ companyId, requester: { employeeId: emp.mona.id, branchId: branchA, userId: emp.mona.userId }, scheduleId: shift.id, targetEmployeeId: emp.ali.id, reason: "Exam", now: NOW });
    expect(created.ok).toBe(true);
    const swapId = created.ok ? created.swap.id : "";
    expect(await db.notification.count({ where: { companyId, userId: emp.ali.userId, eventType: "SHIFT_SWAP_ASKED" } })).toBe(1);
    // Asking twice for the same shift is refused.
    const again = await createShiftSwap({ companyId, requester: { employeeId: emp.mona.id, branchId: branchA, userId: emp.mona.userId }, scheduleId: shift.id, targetEmployeeId: emp.sara.id, now: NOW });
    expect(again).toEqual({ ok: false, error: "ALREADY_ASKED" });
    // Only Ali can answer.
    expect(await respondToShiftSwap({ companyId, swapId, employeeId: emp.sara.id, userId: emp.sara.userId, accept: true, now: NOW })).toEqual({ ok: false, error: "NOT_FOR_YOU" });
    expect(await respondToShiftSwap({ companyId, swapId, employeeId: emp.ali.id, userId: emp.ali.userId, accept: true, now: NOW })).toEqual({ ok: true, status: "PENDING_MANAGER" });
    expect(await db.notification.count({ where: { companyId, userId: managerA, eventType: "SHIFT_SWAP_TO_APPROVE" } })).toBe(1);
    expect(await db.notification.count({ where: { companyId, userId: managerB, eventType: "SHIFT_SWAP_TO_APPROVE" } })).toBe(0);
    // Another branch's manager cannot decide.
    expect(await decideShiftSwap({ companyId, swapId, actor: actor(managerB), approve: true, now: NOW })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await decideShiftSwap({ companyId, swapId, actor: actor(managerA), approve: true, now: NOW })).toEqual({ ok: true, status: "APPROVED" });
    const after = await db.schedule.findUniqueOrThrow({ where: { id: shift.id } });
    expect(after.employeeId).toBe(emp.ali.id);
  });

  it("exchange on the same day swaps the times", async () => {
    const morning = await scheduleFor("mona", "2026-06-04", "08:00", "16:00");
    const evening = await scheduleFor("sara", "2026-06-04", "16:00", "23:00");
    const created = await createShiftSwap({ companyId, requester: { employeeId: emp.mona.id, branchId: branchA, userId: emp.mona.userId }, scheduleId: morning.id, targetEmployeeId: emp.sara.id, targetScheduleId: evening.id, now: NOW });
    const swapId = created.ok ? created.swap.id : "";
    await respondToShiftSwap({ companyId, swapId, employeeId: emp.sara.id, userId: emp.sara.userId, accept: true, now: NOW });
    expect(await decideShiftSwap({ companyId, swapId, actor: actor(managerA), approve: true, now: NOW })).toMatchObject({ ok: true });
    const mona = await db.schedule.findUniqueOrThrow({ where: { id: morning.id } });
    const sara = await db.schedule.findUniqueOrThrow({ where: { id: evening.id } });
    expect(mona.employeeId).toBe(emp.mona.id);
    expect(mona.expectedStart?.toISOString()).toBe(evening.expectedStart?.toISOString());
    expect(sara.expectedStart?.toISOString()).toBe(morning.expectedStart?.toISOString());
  });

  it("refuses a colleague who already works that day, another branch, and a started shift", async () => {
    const mine = await scheduleFor("mona", "2026-06-05");
    await scheduleFor("ali", "2026-06-05");
    const base = { companyId, requester: { employeeId: emp.mona.id, branchId: branchA, userId: emp.mona.userId }, scheduleId: mine.id, now: NOW };
    expect(await createShiftSwap({ ...base, targetEmployeeId: emp.ali.id })).toEqual({ ok: false, error: "COLLEAGUE_BUSY" });
    expect(await createShiftSwap({ ...base, targetEmployeeId: emp.omar.id })).toEqual({ ok: false, error: "OTHER_BRANCH" });
    expect(await createShiftSwap({ ...base, targetEmployeeId: emp.sara.id, now: new Date("2026-06-05T08:00:00Z") })).toEqual({ ok: false, error: "SHIFT_STARTED" });
  });

  it("expires when a punch appears before approval; a rejection needs a reason; the requester can cancel", async () => {
    const mine = await scheduleFor("mona", "2026-06-06");
    const created = await createShiftSwap({ companyId, requester: { employeeId: emp.mona.id, branchId: branchA, userId: emp.mona.userId }, scheduleId: mine.id, targetEmployeeId: emp.sara.id, now: NOW });
    const swapId = created.ok ? created.swap.id : "";
    await respondToShiftSwap({ companyId, swapId, employeeId: emp.sara.id, userId: emp.sara.userId, accept: true, now: NOW });
    expect(await decideShiftSwap({ companyId, swapId, actor: actor(managerA), approve: false, now: NOW })).toEqual({ ok: false, error: "REASON_REQUIRED" });
    await db.punch.create({ data: { companyId, employeeId: emp.mona.id, branchId: branchA, scheduleId: mine.id, type: "CLOCK_IN", timestamp: NOW, status: "ACCEPTED" } });
    expect(await decideShiftSwap({ companyId, swapId, actor: actor(managerA), approve: true, now: NOW })).toEqual({ ok: false, error: "SHIFT_HAS_PUNCHES" });
    expect((await db.shiftSwapRequest.findUniqueOrThrow({ where: { id: swapId } })).status).toBe("EXPIRED");
    expect((await db.schedule.findUniqueOrThrow({ where: { id: mine.id } })).employeeId).toBe(emp.mona.id);

    const other = await scheduleFor("mona", "2026-06-07");
    const second = await createShiftSwap({ companyId, requester: { employeeId: emp.mona.id, branchId: branchA, userId: emp.mona.userId }, scheduleId: other.id, targetEmployeeId: emp.sara.id, now: NOW });
    const secondId = second.ok ? second.swap.id : "";
    expect(await cancelShiftSwap({ companyId, swapId: secondId, employeeId: emp.sara.id, userId: emp.sara.userId })).toEqual({ ok: false, error: "NOT_FOR_YOU" });
    expect(await cancelShiftSwap({ companyId, swapId: secondId, employeeId: emp.mona.id, userId: emp.mona.userId })).toEqual({ ok: true });
  });

  it("an employee in the swap cannot approve it even as a manager", async () => {
    const shift = await scheduleFor("sara", "2026-06-08");
    const created = await createShiftSwap({ companyId, requester: { employeeId: emp.sara.id, branchId: branchA, userId: emp.sara.userId }, scheduleId: shift.id, targetEmployeeId: emp.mona.id, now: NOW });
    const swapId = created.ok ? created.swap.id : "";
    await respondToShiftSwap({ companyId, swapId, employeeId: emp.mona.id, userId: emp.mona.userId, accept: true, now: NOW });
    expect(await decideShiftSwap({ companyId, swapId, actor: actor(emp.mona.userId, "HR_ADMIN"), approve: true, now: NOW })).toEqual({ ok: false, error: "OWN_SWAP" });
  });
});
