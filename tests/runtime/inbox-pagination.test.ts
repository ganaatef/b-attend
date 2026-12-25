import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { managerInboxPage, managerScopes, type ManagerActor } from "@/lib/mobile/manager";
import { inboxDateWindow } from "@/lib/approvals/inbox-filters";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const suffix = `inbox-${Date.now()}-${Math.random().toString(36).slice(2)}`;
let companyId: string, a: string, b: string, currentA: string, currentB: string, actor: ManagerActor;
const createdAt = new Date("2026-03-03T09:00:00Z");
const date = dayKeyFromYmd("2026-03-03");
const keys: Record<string, string> = {};
beforeAll(async () => {
  companyId = (await db.tenant.create({ data: { name: "Inbox QA", slug: suffix, ownerEmail: `${suffix}@qa.test`, ownerName: "QA", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo", overtimeApprovalSteps: 2, overtimeApproverLevel: "BRANCH" } });
  const branch = async (code: string) => (await db.branch.create({ data: { companyId, name: code, code, status: "ACTIVE" } })).id;
  a = await branch("A"); b = await branch("B");
  const employee = async (code: string, branchId: string, arabicName?: string) => (await db.employee.create({ data: { companyId, employeeCode: code, fullName: code, branchId, arabicName, status: "ACTIVE" } })).id;
  currentA = await employee("One", a, "عامل ألف");
  currentB = await employee("Transferred", b, "عامل منتقل");
  const myself = await employee("Manager", a);
  const user = await db.user.create({ data: { companyId, name: "QA manager", email: `manager-${suffix}@qa.test`, passwordHash: "x", status: "ACTIVE", role: "BRANCH_MANAGER", employeeId: myself } });
  actor = { companyId, userId: user.id, role: user.role, email: user.email, employeeId: "" }; // reverse link only
  await db.branch.update({ where: { id: a }, data: { managerId: user.id } });
  const clock = (id: string, employeeId: string, branchId: string, at = createdAt, requestedById?: string) => ({ id: `${suffix}-${id}`, companyId, employeeId, branchId, date, type: "MANUAL_CLOCK_IN" as const, status: "PENDING" as const, requestedData: '{"clockIn":"08:00"}', createdAt: at, requestedById });
  // More wrongly scoped and self rows than the old cutoff. Current-B people can
  // have an older A request, but their B requests may not crowd it out.
  const earlier = new Date("2026-03-01T00:00:00Z");
  await db.approvalRequest.createMany({ data: [
    ...Array.from({ length: 110 }, (_, i) => clock(`wrong-${i}`, currentB, b, earlier)),
    ...Array.from({ length: 110 }, (_, i) => clock(`own-${i}`, myself, a, earlier)),
    ...Array.from({ length: 110 }, (_, i) => clock(`requested-${i}`, currentA, a, earlier, user.id)),
    clock("historical", currentB, a),
    clock("normal", currentA, a),
  ] });
  keys.historical = `${suffix}-historical`; keys.normal = `${suffix}-normal`;
  keys.mission = (await db.missionRequest.create({ data: { id: `${suffix}-normal`, companyId, employeeId: currentA, date, reason: "test", status: "PENDING", createdAt } })).id; // same timestamp and id in a second table
  await db.approvalRequest.createMany({ data: [
    { ...clock("ot-wait-hr", currentA, a, earlier), type: "OVERTIME", approvalStep: 2 },
    { ...clock("ot-own", myself, a, earlier), type: "OVERTIME" },
    { ...clock("ot-historical", currentB, a), type: "OVERTIME", proposedMinutes: 60 },
  ] });
  keys.ot = `${suffix}-ot-historical`;
  const shift = await db.schedule.create({ data: { companyId, employeeId: currentB, branchId: a, date } });
  const outsiderShift = await db.schedule.create({ data: { companyId, employeeId: currentB, branchId: b, date: dayKeyFromYmd("2026-03-04") } });
  const wrongSwap = (i: number) => ({ id: `${suffix}-swap-wrong-${i}`, companyId, requesterEmployeeId: currentB, requesterScheduleId: outsiderShift.id, targetEmployeeId: currentA, status: "PENDING_MANAGER" as const, createdAt: earlier });
  await db.shiftSwapRequest.createMany({ data: [...Array.from({ length: 1002 }, (_, i) => wrongSwap(i)), { id: `${suffix}-swap-historical`, companyId, requesterEmployeeId: currentB, requesterScheduleId: shift.id, targetEmployeeId: currentA, status: "PENDING_MANAGER", createdAt }] });
  keys.swap = `${suffix}-swap-historical`;
});
afterAll(async () => {
  // Runtime database is isolated; tenant cascade covers all fixtures.
  if (companyId) await db.tenant.delete({ where: { id: companyId } });
  await db.$disconnect();
});
describe("manager inbox filters and stable paging", () => {
  it("filters historical branch, self and requester before taking a page, on the real database", async () => {
    const scopes = await managerScopes(actor);
    const page = await managerInboxPage(actor, scopes, { kind: "CLOCK_FIX", limit: 1 });
    expect(page.items.map(x => x.id)).toEqual([keys.historical]);
    expect(page.items[0].branchId).toBe(a);
    expect(page.more).toBe(true);
    expect(page.next).toBeDefined();
    const second = await managerInboxPage(actor, scopes, { kind: "CLOCK_FIX", limit: 1, after: page.next });
    expect(second.items.map(x => x.id)).toEqual([keys.normal]);
    expect(second.more).toBe(false);
  });
  it("searches bilingual names/code before the limit and uses the company submission time window", async () => {
    const scopes = await managerScopes(actor);
    expect((await managerInboxPage(actor, scopes, { kind: "CLOCK_FIX", query: "منتقل", limit: 1 })).items.map(x => x.id)).toEqual([keys.historical]);
    expect((await managerInboxPage(actor, scopes, { kind: "CLOCK_FIX", query: "TRANSFERRED", limit: 1 })).items.map(x => x.id)).toEqual([keys.historical]);
    expect((await managerInboxPage(actor, scopes, { ...inboxDateWindow("2026-04", "", "Africa/Cairo"), limit: 1 })).items).toEqual([]);
    expect((await managerInboxPage(actor, scopes, { ...inboxDateWindow("2026-04", "2026-03-03", "Africa/Cairo"), kind: "CLOCK_FIX", limit: 1 })).items.map(x => x.id)).toEqual([keys.historical]);
  });
  it("excludes overtime waiting for HR, and includes only historically scoped swaps despite more than 1000 other requests", async () => {
    const scopes = await managerScopes(actor);
    expect((await managerInboxPage(actor, scopes, { kind: "OVERTIME", limit: 3 })).items.map(x => x.id)).toEqual([keys.ot]);
    const swaps = await managerInboxPage(actor, scopes, { kind: "SWAP", limit: 1 });
    expect(swaps.items.map(x => x.id)).toEqual([keys.swap]);
    expect(swaps.more).toBe(false);
    expect((await managerInboxPage(actor, scopes, { kind: "SWAP", query: "منتقل", ...inboxDateWindow("2026-03", "2026-03-03", "Africa/Cairo"), limit: 1 })).items.map(x => x.id)).toEqual([keys.swap]);
  });
  it("walks across kinds without dropping requests tied on date and ID", async () => {
    const scopes = await managerScopes(actor);
    const all = await managerInboxPage(actor, scopes, { limit: 40 });
    let current = await managerInboxPage(actor, scopes, { limit: 2 });
    const seen = [...current.items.map(x => `${x.kind}:${x.id}`)];
    for (let i = 0; current.next && i < 10; i++) {
      current = await managerInboxPage(actor, scopes, { limit: 2, after: current.next });
      seen.push(...current.items.map(x => `${x.kind}:${x.id}`));
    }
    expect(seen).toEqual(all.items.map(x => `${x.kind}:${x.id}`));
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(5);
  });
});
