/** Runtime tests: moving an official holiday on the platform moves it, with its attendance and pay, in every company. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { addOfficialHolidays, announceHolidayChange, removeOfficialHoliday, updateOfficialHoliday } from "@/lib/attendance/official-holidays";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { calculatePayrollLine } from "@/lib/hr/payroll";
import { dayKeyFromYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
// Years no other test uses; the calendar is shared by every company in the database.
const TUE = "2019-04-30", THU = "2019-05-02";
const name = `عيد تجربة ${suffix}`;
let a = "", b = "", own = "", tuesdayWorker = "", thursdayWorker = "", home = "", officialId = "", userId = "";

const company = async (key: string) => {
  const id = (await db.tenant.create({ data: { name: key, slug: `${key}-${suffix}`, ownerEmail: `${key}-${suffix}@h.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId: id, timezone: "Africa/Cairo" } });
  return id;
};
const person = async (code: string) => {
  const id = (await db.employee.create({ data: { companyId: a, employeeCode: code, fullName: code, status: "ACTIVE" } })).id;
  await db.payrollProfile.create({ data: { companyId: a, employeeId: id, baseSalary: 6000, salaryType: "MONTHLY" } });
  return id;
};
const works = async (employeeId: string, ymd: string) => {
  await db.punch.createMany({ data: [["CLOCK_IN", "07:00"], ["CLOCK_OUT", "15:00"]].map(([type, at]) => ({ companyId: a, employeeId, type: type as "CLOCK_IN", timestamp: new Date(`${ymd}T${at}:00Z`), status: "ACCEPTED" as const, insideGeofence: true, source: "MOBILE_APP" as const })) });
  await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd(ymd), timeZone: "Africa/Cairo" });
};
const status = async (employeeId: string, ymd: string) => (await db.attendanceDay.findFirst({ where: { employeeId, date: dayKeyFromYmd(ymd) } }))?.status;
const dates = async (companyId: string) => (await db.publicHoliday.findMany({ where: { companyId }, orderBy: { date: "asc" } })).map((h) => ymdFromDayKey(h.date));
const input = (ymd: string) => ({ ymd, name: `Test ${suffix}`, nameAr: name, estimated: false });

beforeAll(async () => {
  [a, b, own] = [await company("hol-a"), await company("hol-b"), await company("hol-own")];
  userId = (await db.user.create({ data: { companyId: a, email: `u-${suffix}@h.test`, passwordHash: "x", name: "U", role: "EMPLOYEE", status: "ACTIVE" } })).id;
  tuesdayWorker = await person("TUE"); thursdayWorker = await person("THU"); home = await person("HOME");
  officialId = (await addOfficialHolidays([input(TUE)])).added[0].id;
  await works(tuesdayWorker, TUE); await works(thursdayWorker, THU);
  await db.attendanceDay.create({ data: { companyId: a, employeeId: home, date: dayKeyFromYmd(THU), status: "ABSENT" } });
});
afterAll(async () => {
  await db.officialHoliday.deleteMany({ where: { nameAr: name } });
  await db.publicHoliday.deleteMany({ where: { nameAr: name } });
  await db.$disconnect();
});

describe("official holidays of the platform", () => {
  it("reach every company, once", async () => {
    expect(await dates(a)).toEqual([TUE]);
    expect(await dates(b)).toEqual([TUE]);
    expect((await addOfficialHolidays([input(TUE)])).added).toEqual([]);
  });

  it("moved to Thursday: Tuesday becomes an ordinary day and Thursday the paid holiday", async () => {
    expect(await status(tuesdayWorker, TUE)).toBe("HOLIDAY_WORK");
    expect(await status(thursdayWorker, THU)).toBe("NO_SCHEDULE");
    const extra = async (id: string, month: number) => (await calculatePayrollLine(id, a, 2019, month)).overtimePay;
    expect(await extra(tuesdayWorker, 4)).toBeGreaterThan(0);
    expect(await extra(thursdayWorker, 5)).toBe(0);

    await db.publicHoliday.updateMany({ where: { companyId: own }, data: { customized: true } });
    expect(await updateOfficialHoliday(officialId, input(THU))).toMatchObject({ ok: true, moved: true });

    expect(await status(tuesdayWorker, TUE)).toBe("NO_SCHEDULE");
    expect(await status(thursdayWorker, THU)).toBe("HOLIDAY_WORK");
    expect(await status(home, THU)).toBe("HOLIDAY");
    expect(await extra(tuesdayWorker, 4)).toBe(0);
    expect(await extra(thursdayWorker, 5)).toBeGreaterThan(0);
    expect(await dates(b)).toEqual([THU]);
    // A company that chose its own date keeps it.
    expect(await dates(own)).toEqual([TUE]);
    expect(ymdFromDayKey((await db.officialHoliday.findUniqueOrThrow({ where: { id: officialId } })).occasionDate)).toBe(TUE);
  });

  it("a company with its own holiday on the new day keeps one holiday, and follows later moves", async () => {
    await db.publicHoliday.create({ data: { companyId: b, date: dayKeyFromYmd("2019-05-05"), name: "Own" } });
    expect(await updateOfficialHoliday(officialId, input("2019-05-05"))).toMatchObject({ ok: true });
    expect(await dates(b)).toEqual(["2019-05-05"]);
    await updateOfficialHoliday(officialId, input(THU));
    expect(await dates(b)).toEqual([THU]);
  });

  it("does not come back to a company that deleted it", async () => {
    await db.publicHoliday.deleteMany({ where: { companyId: b, officialId } });
    await updateOfficialHoliday(officialId, input("2019-05-06"));
    expect(await dates(b)).toEqual([]);
    await updateOfficialHoliday(officialId, input(THU));
  });

  it("two official holidays never share a day", async () => {
    const other = (await addOfficialHolidays([{ ymd: "2019-05-08", name: `Other ${suffix}`, nameAr: `${name} 2`, estimated: false }])).added[0];
    expect(await updateOfficialHoliday(other.id, { ymd: THU, name: "x", nameAr: "x", estimated: false })).toEqual({ ok: false, error: "DUPLICATE_DATE" });
    await removeOfficialHoliday(other.id);
    expect(await dates(a)).toEqual([THU]);
  });

  it("tells the staff, and cancelling makes it an ordinary day", async () => {
    await announceHolidayChange([a], { nameAr: name, from: dayKeyFromYmd(TUE), to: dayKeyFromYmd(THU) });
    const note = await db.notification.findFirstOrThrow({ where: { userId } });
    expect(note.title).toContain("الخميس");
    expect(note.body).toContain("الثلاثاء");
    await removeOfficialHoliday(officialId);
    expect(await dates(a)).toEqual([]);
    expect(await dates(own)).toEqual([TUE]);
    expect(await status(thursdayWorker, THU)).toBe("NO_SCHEDULE");
  });
});
