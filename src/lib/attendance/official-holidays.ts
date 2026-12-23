/**
 * The platform's calendar of official holidays. Each one is copied to every
 * company, and the copies follow it: when the state moves a holiday to another
 * day, the platform changes one date and every company's attendance and pay
 * follow. A company that chose its own date (or dropped the holiday) is left
 * alone.
 */
import type { OfficialHoliday, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { eachLimit } from "@/lib/each-limit";
import { notifyUsers } from "@/lib/notifications/push";
import { dayKeyFromYmd, formatDayKey, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { recalculateCompanyDate } from "./engine";
import { egyptHolidays } from "./holiday-presets";

type Client = Prisma.TransactionClient | typeof db;

const yearRange = (date: Date) => ({ gte: new Date(Date.UTC(date.getUTCFullYear(), 0, 1)), lt: new Date(Date.UTC(date.getUTCFullYear() + 1, 0, 1)) });

/** Gives the holiday to the companies that do not have it yet. Returns the days whose attendance changed, by company. */
async function copyToCompanies(official: OfficialHoliday, companyIds: string[], client: Client): Promise<Map<string, string[]>> {
  const changed = new Map<string, string[]>();
  if (companyIds.length === 0) return changed;
  const rows = await client.publicHoliday.findMany({ where: { companyId: { in: companyIds }, date: yearRange(official.date) } });
  const usual = egyptHolidays(official.date.getUTCFullYear()).find((p) => p.name === official.name || p.nameAr === official.nameAr)?.ymd;
  const create: string[] = [];
  for (const companyId of companyIds) {
    const own = rows.filter((row) => row.companyId === companyId);
    if (own.some((row) => row.officialId === official.id)) continue;
    const sameDay = own.find((row) => row.date.getTime() === official.date.getTime());
    const sameName = own.find((row) => !row.officialId && (row.name === official.name || (row.nameAr && row.nameAr === official.nameAr)));
    if (sameName && sameName !== sameDay) {
      // Added earlier from the ready list: it follows the platform, unless the company had moved it itself.
      const moves = !sameDay && ymdFromDayKey(sameName.date) === usual;
      await client.publicHoliday.update({ where: { id: sameName.id }, data: { officialId: official.id, ...(moves ? { date: official.date, estimated: official.estimated } : { customized: true }) } });
      if (moves) changed.set(companyId, [usual!, ymdFromDayKey(official.date)]);
    } else if (sameDay) {
      if (!sameDay.officialId) await client.publicHoliday.update({ where: { id: sameDay.id }, data: { officialId: official.id } });
    } else {
      create.push(companyId);
      changed.set(companyId, [ymdFromDayKey(official.date)]);
    }
  }
  if (create.length) await client.publicHoliday.createMany({ data: create.map((companyId) => ({ companyId, officialId: official.id, date: official.date, name: official.name, nameAr: official.nameAr, estimated: official.estimated })), skipDuplicates: true });
  return changed;
}

/** Attendance already recorded on those days is worked out again. Approved payroll keeps its figures. */
async function recalculateDays(changed: Map<string, string[]>) {
  const jobs = [...changed].flatMap(([companyId, days]) => [...new Set(days)].map((ymd) => ({ companyId, ymd })));
  if (jobs.length === 0) return;
  const recorded = await db.attendanceDay.groupBy({ by: ["companyId", "date"], where: { companyId: { in: [...changed.keys()] }, date: { in: [...new Set(jobs.map((j) => j.ymd))].map(dayKeyFromYmd) } } });
  const has = new Set(recorded.map((r) => `${r.companyId}|${ymdFromDayKey(r.date)}`));
  await eachLimit(jobs.filter((j) => has.has(`${j.companyId}|${j.ymd}`)), 3, async ({ companyId, ymd }) => {
    const timeZone = await getCompanyTimeZone(companyId);
    if (ymd <= tenantYmd(new Date(), timeZone)) await recalculateCompanyDate(companyId, ymd, timeZone);
  });
}

const allCompanies = async (client: Client) => (await client.tenant.findMany({ where: { deletedAt: null }, select: { id: true } })).map((t) => t.id);

export type OfficialInput = { ymd: string; name: string; nameAr: string; estimated: boolean };

export async function addOfficialHolidays(list: OfficialInput[]): Promise<{ added: OfficialHoliday[]; skipped: number }> {
  const added: OfficialHoliday[] = [];
  const changed = new Map<string, string[]>();
  await db.$transaction(async (tx) => {
    const companies = await allCompanies(tx);
    for (const item of list) {
      const date = dayKeyFromYmd(item.ymd);
      const taken = await tx.officialHoliday.findFirst({ where: { OR: [{ date }, { date: yearRange(date), nameAr: item.nameAr }] }, select: { id: true } });
      if (taken) continue;
      const official = await tx.officialHoliday.create({ data: { date, occasionDate: date, name: item.name, nameAr: item.nameAr, estimated: item.estimated } });
      added.push(official);
      for (const [companyId, days] of await copyToCompanies(official, companies, tx)) changed.set(companyId, [...(changed.get(companyId) ?? []), ...days]);
    }
  }, { timeout: 120_000 });
  await recalculateDays(changed);
  return { added, skipped: list.length - added.length };
}

/** Changes a holiday, and every company's copy that still follows it. */
export async function updateOfficialHoliday(id: string, input: OfficialInput): Promise<{ ok: true; before: OfficialHoliday; companies: string[]; moved: boolean } | { ok: false; error: "NOT_FOUND" | "DUPLICATE_DATE" }> {
  const date = dayKeyFromYmd(input.ymd);
  const result = await db.$transaction(async (tx) => {
    const before = await tx.officialHoliday.findUnique({ where: { id } });
    if (!before) return { ok: false as const, error: "NOT_FOUND" as const };
    if (await tx.officialHoliday.findFirst({ where: { date, id: { not: id } }, select: { id: true } })) return { ok: false as const, error: "DUPLICATE_DATE" as const };
    const moved = before.date.getTime() !== date.getTime();
    await tx.officialHoliday.update({ where: { id }, data: { date, name: input.name, nameAr: input.nameAr, estimated: input.estimated } });
    const copies = await tx.publicHoliday.findMany({ where: { officialId: id, customized: false }, select: { id: true, companyId: true } });
    const companies = copies.map((c) => c.companyId);
    if (moved) {
      // The company already has a holiday of its own on the new day: that one takes over.
      const own = await tx.publicHoliday.findMany({ where: { companyId: { in: companies }, date, OR: [{ officialId: null }, { officialId: { not: id } }] }, select: { id: true, companyId: true, officialId: true } });
      const taken = new Set(own.map((o) => o.companyId));
      await tx.publicHoliday.deleteMany({ where: { id: { in: copies.filter((c) => taken.has(c.companyId)).map((c) => c.id) } } });
      await tx.publicHoliday.updateMany({ where: { id: { in: own.filter((o) => !o.officialId).map((o) => o.id) } }, data: { officialId: id } });
    }
    await tx.publicHoliday.updateMany({ where: { officialId: id, customized: false }, data: { date, name: input.name, nameAr: input.nameAr, estimated: input.estimated } });
    return { ok: true as const, before, companies, moved };
  }, { timeout: 120_000 });
  if (result.ok && result.moved) await recalculateDays(new Map(result.companies.map((c) => [c, [ymdFromDayKey(result.before.date), input.ymd]])));
  return result;
}

/** Cancels a holiday everywhere, except where the company made it its own. */
export async function removeOfficialHoliday(id: string): Promise<{ before: OfficialHoliday; companies: string[] } | null> {
  const result = await db.$transaction(async (tx) => {
    const before = await tx.officialHoliday.findUnique({ where: { id } });
    if (!before) return null;
    const copies = await tx.publicHoliday.findMany({ where: { officialId: id, customized: false }, select: { companyId: true } });
    await tx.publicHoliday.deleteMany({ where: { officialId: id, customized: false } });
    await tx.officialHoliday.delete({ where: { id } });
    return { before, companies: copies.map((c) => c.companyId) };
  }, { timeout: 120_000 });
  if (result) await recalculateDays(new Map(result.companies.map((c) => [c, [ymdFromDayKey(result.before.date)]])));
  return result;
}

/** The official holidays of this year and later, for one company: a new one, or one that asks for those it lacks. */
export async function giveOfficialHolidays(companyId: string, client: Client = db): Promise<{ total: number; added: number; days: string[] }> {
  const officials = await client.officialHoliday.findMany({ where: { date: { gte: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)) } }, orderBy: { date: "asc" } });
  const days: string[] = [];
  let added = 0;
  for (const official of officials) {
    const changed = (await copyToCompanies(official, [companyId], client)).get(companyId);
    if (changed) { added++; days.push(...changed); }
  }
  return { total: officials.length, added, days };
}

export const recalculateHolidayDays = (companyId: string, days: string[]) => recalculateDays(new Map([[companyId, days]]));

const day = (date: Date) => formatDayKey(date, "ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });

/** Tells everyone in those companies: the staff app's updates and the website's bell. */
export async function announceHolidayChange(companies: string[], change: { nameAr: string; from: Date; to: Date | null }) {
  const users = await db.user.findMany({ where: { companyId: { in: companies }, status: "ACTIVE", deletedAt: null }, select: { id: true, companyId: true } });
  const title = change.to ? `تغيّر موعد عطلة ${change.nameAr} إلى ${day(change.to)}` : `أُلغيت عطلة ${change.nameAr}`;
  const body = change.to ? `${day(change.from)} يوم عمل عادي، والعطلة الرسمية ${day(change.to)}.` : `أصبح ${day(change.from)} يوم عمل عاديًا.`;
  for (let i = 0; i < users.length; i += 2000) {
    await notifyUsers(users.slice(i, i + 2000).map((u) => ({ companyId: u.companyId, userId: u.id, eventType: "PLATFORM_ANNOUNCEMENT", title, body, link: null })));
  }
}
