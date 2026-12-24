/** The week summary: totals, branches, who to follow up, and only the manager's own team. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { attendanceRate, weekSummary } from "@/lib/attendance/weekly";
import { addDaysYmd, dayKeyFromYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const TO = "2026-06-13";
const companies: string[] = [];
const ids: Record<string, string> = {};

async function company(key: string) {
  const id = (await db.tenant.create({ data: { name: key, slug: `${key}-${suffix}`, ownerEmail: `${key}-${suffix}@wk.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  companies.push(id);
  return id;
}
const branch = async (companyId: string, name: string) => (await db.branch.create({ data: { companyId, name, latitude: 30, longitude: 31 } })).id;
const employee = async (companyId: string, key: string, branchId: string) => (ids[key] = (await db.employee.create({ data: { companyId, employeeCode: `${key}-${suffix}`, fullName: key, status: "ACTIVE", branchId } })).id);
const day = (companyId: string, employeeId: string, back: number, data: { status: "ON_TIME" | "LATE" | "ABSENT" | "MISSING_CLOCK_OUT" | "LEAVE"; late?: number; overtime?: number }) => {
  const date = dayKeyFromYmd(addDaysYmd(TO, -back));
  const came = data.status !== "ABSENT" && data.status !== "LEAVE";
  return db.attendanceDay.create({ data: { companyId, employeeId, date, status: data.status, lateMinutes: data.late ?? 0, overtimeMinutes: data.overtime ?? 0, actualClockIn: came ? new Date(date.getTime() + 7 * 3_600_000) : null } });
};

beforeAll(async () => {
  const a = (ids.a = await company("wka"));
  const north = (ids.north = await branch(a, "North"));
  const south = await branch(a, "South");
  await employee(a, "late", north);
  await employee(a, "absent", south);
  await employee(a, "good", south);
  for (const back of [0, 1, 6]) await day(a, ids.late, back, { status: "LATE", late: 20 });
  await day(a, ids.absent, 0, { status: "ABSENT" });
  await day(a, ids.absent, 2, { status: "ABSENT" });
  await day(a, ids.good, 0, { status: "ON_TIME", overtime: 90 });
  await day(a, ids.good, 1, { status: "LEAVE" });
  await day(a, ids.good, 3, { status: "MISSING_CLOCK_OUT" });
  // The week before, one day outside both weeks, and today's unfinished day.
  await day(a, ids.good, 7, { status: "ON_TIME" });
  await day(a, ids.late, 13, { status: "ABSENT" });
  await day(a, ids.late, 14, { status: "ABSENT" });
  await day(a, ids.late, -1, { status: "ABSENT" });
  const b = await company("wkb");
  await employee(b, "other", await branch(b, "Elsewhere"));
  await day(b, ids.other, 0, { status: "ABSENT" });
});
afterAll(async () => {
  for (const id of companies) await db.tenant.delete({ where: { id } });
  await db.$disconnect();
});

describe("week summary", () => {
  it("counts the seven days and the seven before them", async () => {
    const week = await weekSummary(ids.a, {}, TO);
    expect([week.from, week.to]).toEqual(["2026-06-07", TO]);
    expect(week.now).toEqual({ present: 5, absent: 2, lateDays: 3, lateMinutes: 60, overtimeMinutes: 90, missingOut: 1 });
    expect(week.before).toMatchObject({ present: 1, absent: 1 });
    expect(attendanceRate(week.now)).toBe(71);
    expect(attendanceRate({ present: 0, absent: 0 })).toBeNull();
  });

  it("puts the weakest branch first and names only repeated cases", async () => {
    const week = await weekSummary(ids.a, {}, TO);
    expect(week.branches.map((b) => [b.name, b.present, b.absent])).toEqual([["South", 2, 2], ["North", 3, 0]]);
    expect(week.followUp.map((p) => p.name)).toEqual(["absent", "late"]);
  });

  it("shows a manager only their own team", async () => {
    const week = await weekSummary(ids.a, { branchId: ids.north }, TO);
    expect(week.now).toMatchObject({ present: 3, absent: 0 });
    expect(week.branches).toHaveLength(1);
    expect(week.followUp.map((p) => p.name)).toEqual(["late"]);
  });
});
