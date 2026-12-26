/** Manager month closing in the staff app: list, detail, settling absences, approving a forgotten clock-out. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { loadTeamMonth } from "@/lib/attendance/team-month";
import { closingDetail, closingList, settleAbsences } from "@/lib/mobile/closing";
import { managerDecide, managerScopes, type ManagerActor } from "@/lib/mobile/manager";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { ensureDefaultLeaveTypes } from "@/lib/hr/leave-balances";
import { submitForgotClockOut } from "@/lib/attendance/forgot-clock-out";
import { dayKeyFromYmd, shiftInstants, zonedDateTime } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const TZ = "Africa/Cairo";
let companyId = "";
let actor: ManagerActor;
let cookId = "";
let cookUserId = "";
let branchId = "";

beforeAll(async () => {
  companyId = (await db.tenant.create({ data: { name: "mc", slug: `mc-${suffix}`, ownerEmail: `o-${suffix}@mc.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId, timezone: TZ } });
  branchId = (await db.branch.create({ data: { companyId, name: "A", code: `MC-${suffix}`, status: "ACTIVE" } })).id;
  const policy = await db.shiftPolicy.create({ data: { companyId, name: "Day", startTime: "09:00", endTime: "17:00" } });
  const mgrEmp = await db.employee.create({ data: { companyId, employeeCode: `M-${suffix}`, fullName: "Manager", branchId, status: "ACTIVE" } });
  const mgr = await db.user.create({ data: { companyId, name: "Manager", email: `m-${suffix}@mc.test`, passwordHash: HASH, role: "BRANCH_MANAGER", status: "ACTIVE", employeeId: mgrEmp.id } });
  await db.branch.update({ where: { id: branchId }, data: { managerId: mgr.id } });
  actor = { companyId, userId: mgr.id, role: "BRANCH_MANAGER", email: mgr.email, employeeId: mgrEmp.id };
  const cook = await db.employee.create({ data: { companyId, employeeCode: `C-${suffix}`, fullName: "Cook", branchId, status: "ACTIVE" } });
  cookId = cook.id;
  cookUserId = (await db.user.create({ data: { companyId, name: "Cook", email: `c-${suffix}@mc.test`, passwordHash: HASH, role: "EMPLOYEE", status: "ACTIVE", employeeId: cook.id } })).id;
  // Absent on Dec 2 and 3 (scheduled), missing clock-out on Dec 5.
  for (const ymd of ["2026-12-02", "2026-12-03"]) {
    await db.schedule.create({ data: { companyId, employeeId: cookId, branchId, shiftPolicyId: policy.id, date: dayKeyFromYmd(ymd), ...shiftInstants(ymd, "09:00", "17:00", TZ), status: "SCHEDULED" } });
    await db.attendanceDay.create({ data: { companyId, employeeId: cookId, branchId, date: dayKeyFromYmd(ymd), status: "ABSENT" } });
  }
  await db.attendanceDay.create({ data: { companyId, employeeId: cookId, branchId, date: dayKeyFromYmd("2026-12-05"), status: "MISSING_CLOCK_OUT", actualClockIn: zonedDateTime("2026-12-05", "09:00", TZ) } });
  await db.punch.create({ data: { companyId, employeeId: cookId, branchId, type: "CLOCK_IN", timestamp: zonedDateTime("2026-12-05", "09:00", TZ), source: "MOBILE_APP", status: "ACCEPTED", insideGeofence: true } });
});

afterAll(async () => {
  if (companyId) {
    await db.notification.deleteMany({ where: { companyId } });
    await db.approvalRequest.deleteMany({ where: { companyId } });
    await db.auditLog.deleteMany({ where: { companyId } });
    await db.punch.deleteMany({ where: { companyId } });
    await db.attendanceDay.deleteMany({ where: { companyId } });
    await db.schedule.deleteMany({ where: { companyId } });
    await db.shiftPolicy.deleteMany({ where: { companyId } });
    await db.branch.updateMany({ where: { companyId }, data: { managerId: null } });
    await db.leaveRequest.deleteMany({ where: { companyId } });
    await db.leaveBalance.deleteMany({ where: { companyId } });
    await db.leaveType.deleteMany({ where: { companyId } });
    await db.user.deleteMany({ where: { companyId } });
    await db.employee.deleteMany({ where: { companyId } });
    await db.branch.deleteMany({ where: { companyId } });
    await db.companySettings.deleteMany({ where: { companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  await db.$disconnect();
});

describe("month closing", () => {
  it("lists the cook with 2 absences and 1 missing clock-out, never the manager himself", async () => {
    const rows = await closingList(actor, await managerScopes(actor), 2026, 12);
    expect(rows.map((r) => r.id)).toEqual([cookId]);
    expect(rows[0]).toMatchObject({ absent: 2, missingOut: 1, pending: 0 });
  });

  it("loads a bounded scoped monthly matrix: actual dates, no fabricated absence, no foreign branch", async () => {
    const unlinked = await db.employee.create({ data: { companyId, employeeCode: `UNLINKED-${suffix}`, fullName: "Unlinked QA employee", branchId, status: "ACTIVE" } });
    const other = await db.branch.create({ data: { companyId, name: "Matrix Other", code: `MATRIX-${suffix}` } });
    const hidden = await db.employee.create({ data: { companyId, employeeCode: `HIDDEN-${suffix}`, fullName: "Matrix hidden QA", branchId: other.id, status: "ACTIVE" } });
    await db.attendanceDay.create({ data: { companyId, employeeId: hidden.id, date: dayKeyFromYmd("2026-12-02"), status: "ABSENT" } });
    let closedRun: string | null = null;
    try {
      const all = await loadTeamMonth(actor,{year:2026,month:12});
      if (!all || all.invalidPeriod) throw new Error("matrix missing");
      expect(all.dates).toHaveLength(31);
      expect(all.rows.map(r=>r.id).sort()).toEqual([cookId,unlinked.id].sort());
      const cells = all.rows.find(r=>r.id===cookId)!.cells;
      expect(cells.find(c=>c.date==="2026-12-02")).toMatchObject({state:"ABSENT",actionable:true});
      expect(cells.find(c=>c.date==="2026-12-05")).toMatchObject({state:"MISSING",actionable:true});
      expect(cells.find(c=>c.date==="2026-12-04")).toMatchObject({state:"NO_RECORD",actionable:false});
      expect(all.branches.map(b=>b.id)).toEqual([branchId]);
      const filtered=await loadTeamMonth(actor,{year:2026,month:12,filter:"issues"});
      expect(filtered && !filtered.invalidPeriod && filtered.rows.map(r=>r.id)).toEqual([cookId]);
      const forged=await loadTeamMonth(actor,{year:2026,month:12,branch:other.id});
      expect(forged && !forged.invalidPeriod && forged.total).toBe(0);
      await db.companySettings.update({where:{companyId},data:{payrollCloseDay:25}});
      const cutoff=await loadTeamMonth(actor,{year:2026,month:12});
      expect(cutoff && !cutoff.invalidPeriod && [cutoff.start,cutoff.end]).toEqual(["2026-11-26","2026-12-25"]);
      closedRun=(await db.payrollRun.create({data:{companyId,year:2026,month:12,status:"APPROVED",periodStart:dayKeyFromYmd("2026-11-26"),periodEnd:dayKeyFromYmd("2026-12-25")}})).id;
      const closed=await loadTeamMonth(actor,{year:2026,month:12});
      expect(closed && !closed.invalidPeriod && closed.closed).toBe(true);
      expect(closed && !closed.invalidPeriod && closed.rows.find(r=>r.id===cookId)?.cells.find(c=>c.date==="2026-12-02")).toMatchObject({state:"ABSENT",actionable:false});
      await db.branch.update({where:{id:branchId},data:{managerId:null}});
      expect(await loadTeamMonth(actor,{year:2026,month:12})).toBeNull();
    } finally {
      await db.branch.update({where:{id:branchId},data:{managerId:actor.userId}});
      if(closedRun) await db.payrollRun.delete({where:{id:closedRun}});
      await db.companySettings.update({where:{companyId},data:{payrollCloseDay:0}});
      await db.attendanceDay.deleteMany({where:{companyId,employeeId:hidden.id}});
      await db.employee.deleteMany({where:{id:{in:[unlinked.id,hidden.id]}}});
      await db.branch.delete({where:{id:other.id}});
    }
  });

  it("blocks own-day correction even when the web actor has no direct Employee.userId link", async () => {
    const web = { ...actor, employeeId: "" };
    const scopes = await managerScopes(web);
    expect(await closingDetail(web, scopes, actor.employeeId, 2026, 12)).toBeNull();
    expect(await settleAbsences(web, scopes, actor.employeeId, ["2026-12-02"], {mode:"DAY_OFF"})).toEqual({ok:false,error:"OUT_OF_SCOPE"});
    expect(await settleAbsences(web, scopes, cookId, ["not-a-date"], {mode:"DAY_OFF"})).toEqual({ok:false,error:"INVALID_REQUEST"});
  });

  it("turns an absent day into a day off", async () => {
    const scopes = await managerScopes(actor);
    const res = await settleAbsences(actor, scopes, cookId, ["2026-12-02", "2026-12-04"], { mode: "DAY_OFF" });
    expect(res.ok && res.results).toEqual([{ date: "2026-12-02", ok: true }, { date: "2026-12-04", ok: false, error: "NOT_ABSENT" }]);
    const day = await db.attendanceDay.findFirstOrThrow({ where: { companyId, employeeId: cookId, date: dayKeyFromYmd("2026-12-02") } });
    expect(day.status).toBe("OFF");
  });

  it("requires explicit leave scope and never creates an orphan or document-free sick leave", async () => {
    await ensureDefaultLeaveTypes(companyId);
    const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId, code: "ANNUAL" } } });
    const sick = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId, code: "SICK" } } });
    const scopes = await managerScopes(actor);
    const blocked = await settleAbsences(actor, { ...scopes, leave: { tenant: false, branchIds: [], departmentIds: [], self: false } }, cookId, ["2026-12-03"], { mode: "LEAVE", leaveTypeId: annual.id });
    expect(blocked).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    const sickResult = await settleAbsences(actor, scopes, cookId, ["2026-12-03"], { mode: "LEAVE", leaveTypeId: sick.id });
    expect(sickResult.ok && sickResult.results[0].ok).toBe(false);
    expect(await db.leaveRequest.count({ where: { companyId } })).toBe(0);
    const requests = await Promise.all([1, 2].map(() => settleAbsences(actor, scopes, cookId, ["2026-12-03"], { mode: "LEAVE", leaveTypeId: annual.id })));
    expect(requests.filter(r => r.ok && r.results[0].ok)).toHaveLength(1);
    expect(await db.leaveRequest.count({ where: { companyId, status: "APPROVED" } })).toBe(1);
    expect(await db.leaveBalance.findFirst({ where: { companyId, employeeId: cookId, leaveTypeId: annual.id } })).toMatchObject({ used: 1, pending: 0, remaining: 20 });
    expect(await db.attendanceDay.findFirst({ where: { companyId, employeeId: cookId, date: dayKeyFromYmd("2026-12-03") } })).toMatchObject({ status: "LEAVE" });
  });

  it("approves a forgotten clock-out from the app and closes the day", async () => {
    const emp = { id: cookId, userId: cookUserId, branchId, departmentId: null, fullName: "Cook", arabicName: null };
    const filed = await submitForgotClockOut({ companyId, employee: emp, requestedById: cookUserId, actorEmail: "c@test", ymd: "2026-12-05", hm: "17:15", reason: "forgot" });
    expect(filed.ok).toBe(true);
    const scopes = await managerScopes(actor);
    const detail = await closingDetail(actor, scopes, cookId, 2026, 12);
    const fix = detail!.requests.find((r) => r.kind === "CLOCK_FIX")!;
    expect(fix.fix).toMatchObject({ type: "MANUAL_CLOCK_OUT", time: "17:15" });
    expect(detail!.missingOut[0]).toMatchObject({ date: "2026-12-05", pendingFix: true });
    expect(await managerDecide(actor, { kind: "CLOCK_FIX", id: fix.id, approve: true })).toEqual({ ok: true });
    expect(await managerDecide(actor, { kind: "CLOCK_FIX", id: fix.id, approve: true })).toEqual({ ok: false, error: "NOT_PENDING" });
    const day = await db.attendanceDay.findFirstOrThrow({ where: { companyId, employeeId: cookId, date: dayKeyFromYmd("2026-12-05") } });
    expect(day.actualClockOut?.toISOString()).toBe(zonedDateTime("2026-12-05", "17:15", TZ).toISOString());
  });

  it("does not disclose pending leave outside the leave scope or another payroll period", async () => {
    const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId, code: "ANNUAL" } } });
    const make = (ymd: string) => createLeaveRequest({ companyId, employeeId: cookId, leaveTypeId: annual.id, startYmd: ymd, endYmd: ymd, requestedById: cookUserId });
    const current = await make("2026-12-12");
    const other = await make("2027-02-12");
    if (!current.ok || !other.ok) throw new Error("test leave not created");
    const scopes = await managerScopes(actor);
    const denied = { ...scopes, leave: { tenant: false, branchIds: ["other-branch-fixture"], departmentIds: [], self: false } };
    expect((await closingList(actor, denied, 2026, 12)).find(r => r.id === cookId)?.pending ?? 0).toBe(0);
    expect((await closingList(actor, scopes, 2026, 12)).find(r => r.id === cookId)?.pending).toBe(1);
    const detail = await closingDetail(actor, scopes, cookId, 2026, 12);
    expect(detail?.requests.filter(r => r.kind === "LEAVE").map(r => r.id)).toEqual([current.request.id]);
    expect((await closingDetail(actor, denied, cookId, 2026, 12))?.requests.filter(r => r.kind === "LEAVE")).toEqual([]);
  });

  it("includes unresolved days for a worker who left during the period, but not before it or outside the manager's branch", async () => {
    const otherBranch = await db.branch.create({ data: { companyId, name: "B", code: `MC-B-${suffix}`, status: "ACTIVE" } });
    const makeLeft = async (code: string, atBranch: string, end: string) => {
      const employee = await db.employee.create({ data: { companyId, employeeCode: `${code}-${suffix}`, fullName: code, branchId: atBranch, status: "LEFT", endDate: dayKeyFromYmd(end) } });
      await db.attendanceDay.create({ data: { companyId, employeeId: employee.id, branchId: atBranch, date: dayKeyFromYmd("2026-12-02"), status: "ABSENT" } });
      return employee.id;
    };
    const inPeriod = await makeLeft("LEFT-THIS-MONTH", branchId, "2026-12-10");
    const beforePeriod = await makeLeft("LEFT-EARLIER", branchId, "2026-11-29");
    const outOfScope = await makeLeft("LEFT-OTHER-BRANCH", otherBranch.id, "2026-12-10");
    const scopes = await managerScopes(actor);
    const rows = await closingList(actor, scopes, 2026, 12);
    expect(rows.find((row) => row.id === inPeriod)).toMatchObject({ absent: 1 });
    expect(rows.map((row) => row.id)).not.toContain(beforePeriod);
    expect(rows.map((row) => row.id)).not.toContain(outOfScope);
    expect((await closingList(actor, scopes, 2026, 12, otherBranch.id)).map((row) => row.id)).not.toContain(inPeriod);
  });
});
