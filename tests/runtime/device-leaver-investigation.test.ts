/** One phone per employee, pay for leavers, the penalty cap, investigations, task projects and edits. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { checkClockDevice, decideDevice, resetEmployeeDevice } from "@/lib/attendance/device-lock";
import { managerInbox, managerScopes } from "@/lib/mobile/manager";
import { calculatePayrollLine, generatePayrollRun } from "@/lib/hr/payroll";
import { addInvestigationEntry, answerInvestigation, closeInvestigation, myInvestigations, openInvestigation, setSuspension, suspensionOn } from "@/lib/hr/investigations";
import { overtimeLog } from "@/lib/attendance/overtime-log";
import { commentOnTask, createTasks, editTask, listTeamTasks, transitionTask } from "@/lib/tasks/service";
import { createProject, listProjects } from "@/lib/tasks/projects";
import { payrollMonthOf, payrollPeriod, plannedPeriod } from "@/lib/hr/payroll-period";
import { countActiveEmployees } from "@/lib/billing/seat-subscription";
import { dayKeyFromYmd, tenantYmd, addDaysYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const u = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const id: Record<string, string> = {};
type Actor = { companyId: string; userId: string; role: string; email: string; employeeId: string };
const actor: Record<string, Actor> = {};
const today = tenantYmd(new Date(), "Africa/Cairo");

async function person(key: string, role: string, branchId: string) {
  const e = await db.employee.create({ data: { companyId: id.t, employeeCode: `${key}-${u}`, fullName: key, branchId, status: "ACTIVE" } });
  const user = await db.user.create({ data: { companyId: id.t, employeeId: e.id, name: key, email: `${key}-${u}@t.test`, passwordHash: "x", role: role as never, status: "ACTIVE" } });
  await db.employee.update({ where: { id: e.id }, data: { userId: user.id } });
  id[key] = e.id;
  actor[key] = { companyId: id.t, userId: user.id, role, email: user.email, employeeId: e.id };
}
const phone = (who: string, raw: string | null, mode: "ON" | "OFF" | "STRICT" = "ON", channel: "APP" | "WEB" = "APP") =>
  checkClockDevice({ employee: { id: id[who], companyId: id.t }, mode, device: { id: raw, label: raw }, channel });

beforeAll(async () => {
  id.t = (await db.tenant.create({ data: { name: "dl", slug: `dl-${u}`, ownerEmail: `o-${u}@t.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId: id.t, timezone: "Africa/Cairo", overtimeEnabled: false } });
  id.b1 = (await db.branch.create({ data: { companyId: id.t, name: "B1", code: `B1-${u}`, status: "ACTIVE" } })).id;
  id.b2 = (await db.branch.create({ data: { companyId: id.t, name: "B2", code: `B2-${u}`, status: "ACTIVE" } })).id;
  await person("hr", "HR_ADMIN", id.b1);
  await person("mgr", "BRANCH_MANAGER", id.b1);
  await db.branch.update({ where: { id: id.b1 }, data: { managerId: actor.mgr.userId } });
  await person("ali", "EMPLOYEE", id.b1);
  await person("omar", "EMPLOYEE", id.b1);
  await person("far", "EMPLOYEE", id.b2);
  for (const who of ["ali", "omar", "far"]) await db.payrollProfile.create({ data: { companyId: id.t, employeeId: id[who], salaryType: "MONTHLY", baseSalary: 9000, active: true } });
});
afterAll(async () => {
  const w = { where: { companyId: id.t } };
  for (const m of ["notification", "auditLog", "taskEvent", "task", "taskProject", "investigation", "employeeDevice", "penaltyCase", "penaltyPolicyItem", "employeeWarning", "payrollAdjustment", "payrollRunLine", "payrollRun", "payrollProfile", "attendanceRule", "attendanceDay", "user", "employee", "branch", "companySettings"] as const) {
    await (db[m] as unknown as { deleteMany: (a: typeof w) => Promise<unknown> }).deleteMany(w);
  }
  await db.tenant.delete({ where: { id: id.t } });
  await db.$disconnect();
});

describe("one phone per employee", () => {
  it("a colleague cannot be clocked in from my phone, and the manager is told once", async () => {
    expect(await phone("ali", "phone-ali")).toEqual({ ok: true });
    expect(await phone("ali", "phone-ali")).toEqual({ ok: true });
    expect(await phone("omar", "phone-ali")).toEqual({ ok: false, code: "DEVICE_OF_COLLEAGUE" });
    expect(await phone("omar", "phone-ali")).toEqual({ ok: false, code: "DEVICE_OF_COLLEAGUE" });
    expect(await db.notification.count({ where: { companyId: id.t, eventType: "DEVICE_MISUSE", userId: actor.mgr.userId } })).toBe(1);
  });
  it("neither an old app version nor the website gets around a registered phone", async () => {
    expect(await phone("ali", null)).toEqual({ ok: false, code: "DEVICE_ID_REQUIRED" });
    expect(await phone("ali", "web:browser-1", "ON", "WEB")).toEqual({ ok: false, code: "USE_YOUR_PHONE" });
    expect(await phone("omar", null)).toEqual({ ok: true });
    expect(await phone("omar", null, "STRICT")).toEqual({ ok: false, code: "DEVICE_ID_REQUIRED" });
    expect(await phone("omar", "phone-ali", "OFF")).toEqual({ ok: true });
  });
  it("a new phone waits for the manager; approval replaces the old one", async () => {
    expect(await phone("ali", "phone-new")).toEqual({ ok: false, code: "DEVICE_CHANGED" });
    const item = (await managerInbox(actor.mgr, await managerScopes(actor.mgr))).find((x) => x.kind === "DEVICE")!;
    expect(item.device).toEqual({ label: "phone-new", current: "phone-ali" });
    expect((await decideDevice(actor.ali, item.id, true, null)).ok).toBe(false);
    expect(await decideDevice(actor.mgr, item.id, true, null)).toEqual({ ok: true });
    expect(await phone("ali", "phone-new")).toEqual({ ok: true });
    expect(await phone("omar", "phone-ali")).toEqual({ ok: true }); // the old phone is free again
  });
  it("the app takes over from the website; another browser waits for the manager", async () => {
    expect(await phone("hr", "web:one", "ON", "WEB")).toEqual({ ok: true });
    expect(await phone("hr", "web:two", "ON", "WEB")).toEqual({ ok: false, code: "DEVICE_CHANGED" });
    expect(await phone("hr", null)).toEqual({ ok: true });
    expect(await phone("hr", "phone-new")).toEqual({ ok: false, code: "DEVICE_OF_COLLEAGUE" });
    expect(await phone("hr", "phone-hr")).toEqual({ ok: true });
    expect(await phone("hr", "web:one", "ON", "WEB")).toEqual({ ok: false, code: "USE_YOUR_PHONE" });
  });
  it("two first punches at once register one phone", async () => {
    const both = await Promise.all([phone("far", "far-1"), phone("far", "far-2")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
  });
  it("only a manager in scope can remove a phone", async () => {
    expect((await resetEmployeeDevice(actor.mgr, id.far)).ok).toBe(false);
    expect(await resetEmployeeDevice(actor.hr, id.far)).toEqual({ ok: true });
    expect(await phone("far", "far-3")).toEqual({ ok: true });
  });
});

describe("pay", () => {
  it("a closing day the month doesn't have is its last day", () => {
    const d = (y: number, m: number, c: number) => { const p = plannedPeriod(y, m, c); return [ymdFromDayKey(p.start), ymdFromDayKey(p.end)]; };
    expect(d(2027, 2, 30)).toEqual(["2027-01-31", "2027-02-28"]);
    expect(d(2027, 3, 30)).toEqual(["2027-03-01", "2027-03-30"]);
    expect(d(2027, 1, 20)).toEqual(["2026-12-21", "2027-01-20"]);
  });
  it("someone who left mid-month is paid to their last day and is on the run; the next month they are not", async () => {
    await db.employee.update({ where: { id: id.far }, data: { status: "LEFT", endDate: dayKeyFromYmd("2026-03-10") } });
    for (const [d, status] of [["2026-03-05", "ABSENT"], ["2026-03-20", "ABSENT"]] as const) await db.attendanceDay.create({ data: { companyId: id.t, employeeId: id.far, date: dayKeyFromYmd(d), status } });
    const line = await calculatePayrollLine(id.far, id.t, 2026, 3);
    expect(line.basePay).toBe(3000); // 10 days of 30
    expect(line.summary.absentDays).toBe(1); // nothing after the last day
    const march = await generatePayrollRun({ companyId: id.t, month: 3, year: 2026, createdById: actor.hr.userId });
    const april = await generatePayrollRun({ companyId: id.t, month: 4, year: 2026, createdById: actor.hr.userId });
    expect(await db.payrollRunLine.count({ where: { payrollRunId: march.runId, employeeId: id.far } })).toBe(1);
    expect(await db.payrollRunLine.count({ where: { payrollRunId: april.runId, employeeId: id.far } })).toBe(0);
    expect((await calculatePayrollLine(id.ali, id.t, 2026, 3)).basePay).toBe(9000);
    await db.employee.update({ where: { id: id.far }, data: { endDate: dayKeyFromYmd("2026-03-31") } });
    expect((await calculatePayrollLine(id.far, id.t, 2026, 3)).basePay).toBe(9000);
  });
  it("someone who joined inside the period is paid for their days, only when the company entered the date", async () => {
    await db.employee.update({ where: { id: id.omar }, data: { startDate: dayKeyFromYmd("2026-08-16"), startDateConfirmed: false } });
    expect((await calculatePayrollLine(id.omar, id.t, 2026, 8)).basePay).toBe(9000);
    const run = await generatePayrollRun({ companyId: id.t, month: 8, year: 2026, createdById: actor.hr.userId });
    expect(run.warnings.some((w) => w.includes("start date not entered"))).toBe(true);
    await db.employee.update({ where: { id: id.omar }, data: { startDateConfirmed: true } });
    expect((await calculatePayrollLine(id.omar, id.t, 2026, 8)).basePay).toBe(4800); // 16 days
    expect((await calculatePayrollLine(id.omar, id.t, 2026, 9)).basePay).toBe(9000);
    const july = await generatePayrollRun({ companyId: id.t, month: 7, year: 2026, createdById: actor.hr.userId });
    expect(await db.payrollRunLine.count({ where: { payrollRunId: july.runId, employeeId: id.omar } })).toBe(0);
    await db.employee.update({ where: { id: id.omar }, data: { startDate: null, startDateConfirmed: false } });
  });
  it("closing on the 25th: no day is counted twice or lost when the day changes, and old runs keep theirs", async () => {
    const days = async (y: number, m: number) => { const p = await payrollPeriod(id.t, y, m); return [ymdFromDayKey(p.start), ymdFromDayKey(p.end)]; };
    expect(await days(2026, 10)).toEqual(["2026-10-01", "2026-10-31"]);
    await generatePayrollRun({ companyId: id.t, month: 10, year: 2026, createdById: actor.hr.userId });
    await db.companySettings.update({ where: { companyId: id.t }, data: { payrollCloseDay: 25 } });
    expect(await days(2026, 10)).toEqual(["2026-10-01", "2026-10-31"]);
    expect(await days(2026, 11)).toEqual(["2026-11-01", "2026-11-25"]);
    const nov = await generatePayrollRun({ companyId: id.t, month: 11, year: 2026, createdById: actor.hr.userId });
    expect(await days(2026, 12)).toEqual(["2026-11-26", "2026-12-25"]);
    await db.companySettings.update({ where: { companyId: id.t }, data: { payrollCloseDay: 0 } });
    expect(await days(2026, 12)).toEqual(["2026-11-26", "2026-12-31"]);
    await db.companySettings.update({ where: { companyId: id.t }, data: { payrollCloseDay: 25 } });
    // An absence on 28 November belongs to December.
    await db.attendanceDay.create({ data: { companyId: id.t, employeeId: id.mgr, date: dayKeyFromYmd("2026-11-28"), status: "ABSENT" } });
    await db.payrollProfile.create({ data: { companyId: id.t, employeeId: id.mgr, salaryType: "MONTHLY", baseSalary: 9000, active: true } });
    expect((await calculatePayrollLine(id.mgr, id.t, 2026, 11, nov.runId)).summary.absentDays).toBe(0);
    expect((await calculatePayrollLine(id.mgr, id.t, 2026, 12)).summary.absentDays).toBe(1);
    expect(await payrollMonthOf(id.t, new Date("2027-02-24T10:00:00Z"))).toMatchObject({ year: 2027, month: 2 });
    expect(await payrollMonthOf(id.t, new Date("2027-12-27T10:00:00Z"))).toMatchObject({ year: 2028, month: 1 });
    await db.companySettings.update({ where: { companyId: id.t }, data: { payrollCloseDay: 0 } });
    await db.payrollRun.deleteMany({ where: { companyId: id.t, month: { in: [10, 11] } } });
  });
  it("people in the archive take no place in the subscription", async () => {
    expect(await countActiveEmployees(db, id.t)).toBe(4);
    expect(await db.employee.count({ where: { companyId: id.t } })).toBe(5);
  });
  it("automatic penalties stop at five days' pay, less the penalties HR approved", async () => {
    await db.attendanceRule.create({ data: { companyId: id.t, kind: "PENALTY", trigger: "ABSENT", minMinutes: 0, fromOccurrence: 1, amountType: "DAY_FRACTION", value: 1, active: true, effectiveFrom: dayKeyFromYmd("2026-01-01") } });
    for (let i = 1; i <= 7; i++) await db.attendanceDay.create({ data: { companyId: id.t, employeeId: id.omar, date: dayKeyFromYmd(`2026-05-0${i}`), status: "ABSENT" } });
    expect((await calculatePayrollLine(id.omar, id.t, 2026, 5)).ruleDeductions).toBe(1500);
    await db.penaltyCase.create({ data: { companyId: id.t, employeeId: id.omar, title: "x", occurredOn: dayKeyFromYmd("2026-05-02"), occurrence: 1, days: 2, status: "APPROVED", requestedById: actor.hr.userId } });
    expect((await calculatePayrollLine(id.omar, id.t, 2026, 5)).ruleDeductions).toBe(900);
  });
  it("overtime the company does not pay is still in the manager's log, not in pay", async () => {
    await db.attendanceDay.create({ data: { companyId: id.t, employeeId: id.ali, date: dayKeyFromYmd("2026-06-03"), status: "OVERTIME", overtimeMinutes: 90, workedMinutes: 570 } });
    const log = (await overtimeLog(actor.mgr, "2026-06"))!;
    expect(log.paid).toBe(false);
    expect(log.people).toMatchObject([{ id: id.ali, minutes: 90 }]);
    expect(await overtimeLog(actor.ali, "2026-06")).toBeNull();
    expect((await calculatePayrollLine(id.ali, id.t, 2026, 6)).overtimePay).toBe(0);
  });
});

describe("investigations", () => {
  it("runs from referral to penalty; the employee sees only questions and answers", async () => {
    const policy = await db.penaltyPolicyItem.create({ data: { companyId: id.t, category: "c", title: "Cash shortage", steps: [1, 2] } });
    expect((await openInvestigation(actor.mgr, { employeeId: id.far, title: "Outside", occurredOn: today })).ok).toBe(false);
    expect(await openInvestigation(actor.mgr, { employeeId: id.mgr, title: "Myself", occurredOn: today })).toEqual({ ok: false, error: "OWN_REQUEST" });
    const opened = await openInvestigation(actor.mgr, { employeeId: id.ali, title: "Shortage", occurredOn: addDaysYmd(today, -2) });
    if (!opened.ok) throw new Error(opened.error);
    expect(await addInvestigationEntry(actor.mgr, opened.id, { kind: "QUESTION", text: "Why?" })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect((await addInvestigationEntry(actor.hr, opened.id, { kind: "QUESTION", text: "Why?" })).ok).toBe(true);
    expect((await addInvestigationEntry(actor.hr, opened.id, { kind: "WITNESS", text: "I saw it", speaker: "W" })).ok).toBe(true);
    expect(await closeInvestigation(actor.hr, opened.id, { outcome: "PENALTY", notes: "proved", policyItemId: policy.id })).toEqual({ ok: false, error: "NO_ANSWER" });
    expect(await answerInvestigation({ companyId: id.t, employeeId: id.omar, userId: actor.omar.userId, email: "x", id: opened.id, text: "not mine" })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await answerInvestigation({ companyId: id.t, employeeId: id.ali, userId: actor.ali.userId, email: "x", id: opened.id, text: "I was away" })).ok).toBe(true);
    expect((await myInvestigations(id.t, id.ali))[0].entries.map((e) => e.kind)).toEqual(["QUESTION", "ANSWER"]);

    expect(await setSuspension(actor.hr, opened.id, today, addDaysYmd(today, 60))).toEqual({ ok: false, error: "SUSPENSION_INVALID" });
    expect((await setSuspension(actor.hr, opened.id, today, addDaysYmd(today, 59))).ok).toBe(true);
    expect(await suspensionOn(id.t, id.ali, dayKeyFromYmd(today))).toBeTruthy();
    expect(await suspensionOn(id.t, id.omar, dayKeyFromYmd(today))).toBeNull();
    await db.attendanceDay.create({ data: { companyId: id.t, employeeId: id.ali, date: dayKeyFromYmd(today), status: "ABSENT" } });
    const [y, m] = today.split("-").map(Number);
    const line = await calculatePayrollLine(id.ali, id.t, y, m);
    expect([line.basePay, line.absenceDeduction, line.ruleDeductions]).toEqual([9000, 0, 0]);

    expect((await closeInvestigation(actor.hr, opened.id, { outcome: "PENALTY", notes: "proved", policyItemId: policy.id })).ok).toBe(true);
    const row = await db.investigation.findUniqueOrThrow({ where: { id: opened.id } });
    expect(await db.penaltyCase.findUniqueOrThrow({ where: { id: row.penaltyCaseId! } })).toMatchObject({ status: "PENDING", days: 1, employeeStatement: "I was away" });
    expect(await suspensionOn(id.t, id.ali, dayKeyFromYmd(addDaysYmd(today, 1)))).toBeNull();
    expect(await answerInvestigation({ companyId: id.t, employeeId: id.ali, userId: actor.ali.userId, email: "x", id: opened.id, text: "late" })).toEqual({ ok: false, error: "CLOSED" });
  });
});

describe("tasks", () => {
  it("projects, dependencies, edits and comments", async () => {
    const project = await createProject(actor.mgr, { name: "New branch" });
    if (!project.ok) throw new Error(project.error);
    const first = await createTasks(actor.mgr, { title: "Paint", assigneeEmployeeIds: [id.ali], projectId: project.id });
    if (!first.ok) throw new Error(first.error);
    const second = await createTasks(actor.mgr, { title: "Move in", assigneeEmployeeIds: [id.ali], projectId: project.id, dependsOnId: first.id });
    if (!second.ok) throw new Error(second.error);
    expect(await transitionTask(actor.ali, second.id, { action: "start" })).toEqual({ ok: false, error: "WAITING_FOR_OTHER" });
    expect((await transitionTask(actor.ali, first.id, { action: "start" })).ok).toBe(true);
    expect((await transitionTask(actor.ali, first.id, { action: "submit", comment: "done" })).ok).toBe(true);
    expect((await transitionTask(actor.mgr, first.id, { action: "approve" })).ok).toBe(true);
    expect((await transitionTask(actor.ali, second.id, { action: "start" })).ok).toBe(true);
    expect((await listProjects(actor.mgr))!.projects[0]).toMatchObject({ total: 2, done: 1 });
    expect((await listTeamTasks(actor.mgr, { projectId: project.id }))!.tasks).toHaveLength(1);

    expect(await editTask(actor.ali, second.id, { title: "Mine" })).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(await editTask(actor.mgr, second.id, { title: "Move in", assigneeEmployeeId: id.hr }).then((r) => r.ok)).toBe(true);
    const moved = await db.task.findUniqueOrThrow({ where: { id: second.id } });
    expect([moved.assigneeEmployeeId, moved.status, moved.projectId]).toEqual([id.hr, "ASSIGNED", null]);
    expect(await editTask(actor.mgr, first.id, { title: "x" })).toEqual({ ok: false, error: "TASK_CLOSED" });

    await commentOnTask(actor.mgr, second.id, "How is it going?");
    expect(await db.notification.count({ where: { companyId: id.t, userId: actor.hr.userId, eventType: "TASK_COMMENTED" } })).toBe(1);
  });
});
