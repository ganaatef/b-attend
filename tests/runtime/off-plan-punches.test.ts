/** Runtime tests: work with no shift or at another time than the shift is recorded as usual and flagged. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { shiftFlag } from "@/lib/attendance/shift-flags";
import { resolveClockContext } from "@/lib/attendance/clock-context";
import { teamToday } from "@/lib/mobile/team-today";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId = "", policyId = "", ownerId = "";
const zone = "Africa/Cairo";
const person = async (code: string) => (await db.employee.create({ data: { companyId, employeeCode: code, fullName: code, status: "ACTIVE" } })).id;
const punch = (employeeId: string, type: "CLOCK_IN" | "CLOCK_OUT", at: string, scheduleId: string | null = null) => db.punch.create({ data: { companyId, employeeId, type, timestamp: new Date(at), status: "ACCEPTED", insideGeofence: true, source: "MOBILE_APP", scheduleId } });
/** 08:00–16:00 in Cairo. */
const shift = (employeeId: string, ymd: string) => db.schedule.create({ data: { companyId, employeeId, date: dayKeyFromYmd(ymd), shiftPolicyId: policyId, status: "SCHEDULED", expectedStart: new Date(`${ymd}T06:00:00Z`), expectedEnd: new Date(`${ymd}T14:00:00Z`) } });
const recalc = (employeeId: string, ymd: string) => recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd(ymd), timeZone: zone });

beforeAll(async () => {
  companyId = (await db.tenant.create({ data: { name: "off", slug: `off-${suffix}`, ownerEmail: `o-${suffix}@off.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId, timezone: zone } });
  ownerId = (await db.user.create({ data: { companyId, email: `o-${suffix}@off.test`, passwordHash: "x", name: "O", role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  policyId = (await db.shiftPolicy.create({ data: { companyId, name: "Day", startTime: "08:00", endTime: "16:00", weekendDays: "", overtimeStartsAfterMinutes: 480 } })).id;
});
afterAll(async () => { await db.$disconnect(); });

describe("work at another time than the shift", () => {
  it("counts the hours, with no lateness or early leave, and is flagged", async () => {
    const id = await person("EVENING");
    const s = await shift(id, "2026-11-02");
    await punch(id, "CLOCK_IN", "2026-11-02T16:00:00Z", s.id); await punch(id, "CLOCK_OUT", "2026-11-02T23:00:00Z", s.id);
    const day = await recalc(id, "2026-11-02");
    expect(day).toMatchObject({ status: "ON_TIME", lateMinutes: 0, earlyLeaveMinutes: 0, workedMinutes: 420 });
    expect(shiftFlag(day)).toBe("OUTSIDE_SHIFT");
  });

  it("keeps ordinary lateness as it was", async () => {
    const id = await person("LATE");
    const s = await shift(id, "2026-11-02");
    await punch(id, "CLOCK_IN", "2026-11-02T08:00:00Z", s.id); await punch(id, "CLOCK_OUT", "2026-11-02T14:00:00Z", s.id);
    const day = await recalc(id, "2026-11-02");
    expect(day).toMatchObject({ status: "LATE", lateMinutes: 120 });
    expect(shiftFlag(day)).toBeNull();
  });

  it("stays on the clock after a late start, past the shift's own window", async () => {
    const id = await person("OPEN");
    const s = await shift(id, "2026-11-02");
    await punch(id, "CLOCK_IN", "2026-11-02T17:00:00Z", s.id);
    expect((await resolveClockContext({ companyId, employeeId: id, now: new Date("2026-11-02T23:30:00Z"), timeZone: zone })).onTheClock).toBe(true);
  });

  it("keeps work done before a shift was added to the same day", async () => {
    const id = await person("ADDED");
    await punch(id, "CLOCK_IN", "2026-11-02T18:00:00Z"); await punch(id, "CLOCK_OUT", "2026-11-02T21:00:00Z");
    expect((await recalc(id, "2026-11-02")).status).toBe("NO_SCHEDULE");
    await shift(id, "2026-11-02");
    const day = await recalc(id, "2026-11-02");
    expect(day.workedMinutes).toBe(180);
    expect(shiftFlag(day)).toBe("OUTSIDE_SHIFT");
  });

  it("does not turn last night's clock-out into a missed shift", async () => {
    const id = await person("NIGHT");
    await punch(id, "CLOCK_IN", "2026-11-01T20:00:00Z"); await punch(id, "CLOCK_OUT", "2026-11-02T04:00:00Z");
    await shift(id, "2026-11-02");
    expect((await recalc(id, "2026-11-02")).status).toBe("ABSENT");
    expect((await recalc(id, "2026-11-01")).workedMinutes).toBe(480);
  });
});

describe("work without a schedule", () => {
  it("a second night does not start with the first night's clock-out", async () => {
    const id = await person("TWO");
    await punch(id, "CLOCK_IN", "2026-11-03T18:00:00Z"); await punch(id, "CLOCK_OUT", "2026-11-04T04:00:00Z");
    await punch(id, "CLOCK_IN", "2026-11-04T18:00:00Z");
    expect(await recalc(id, "2026-11-04")).toMatchObject({ status: "NO_SCHEDULE", actualClockOut: null, requiresApproval: true });
    expect(await recalc(id, "2026-11-03")).toMatchObject({ workedMinutes: 600, requiresApproval: false });
  });

  it("the manager sees who worked off the plan, and who is still expected", async () => {
    const now = new Date("2026-11-10T19:00:00Z");
    const free = await person("FREE"), evening = await person("SHIFTED"), waiting = await person("WAITING");
    await punch(free, "CLOCK_IN", "2026-11-10T07:00:00Z"); await recalc(free, "2026-11-10");
    const s = await shift(evening, "2026-11-10");
    await punch(evening, "CLOCK_IN", "2026-11-10T17:00:00Z", s.id); await recalc(evening, "2026-11-10");
    const team = (await teamToday({ companyId, userId: ownerId, role: "COMPANY_OWNER", email: "o@off.test", employeeId: "" }, now))!;
    const of = (id: string) => team.people.find((p) => p.id === id)!;
    expect(of(free)).toMatchObject({ state: "IN", flag: "NO_SHIFT" });
    expect(of(evening)).toMatchObject({ state: "IN", flag: "OUTSIDE_SHIFT" });
    expect(of(waiting)).toMatchObject({ state: "NOT_YET", flag: null });
    expect(team.counts).toMatchObject({ noShift: 1, outsideShift: 1 });
  });
});
