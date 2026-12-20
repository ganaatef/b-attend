/**
 * Public holiday lookups (company-scoped). Holiday dates are day keys (UTC
 * midnight of the tenant's calendar date), the same as Schedule.date.
 */

import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDaysYmd, dayKeyFromYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

type Client = Prisma.TransactionClient | typeof db;

/** Tenant dates ("YYYY-MM-DD") of the company's public holidays from `fromYmd` to `toYmd` inclusive. */
export async function loadHolidayYmds(companyId: string, fromYmd: string, toYmd: string, client: Client = db): Promise<Set<string>> {
  const rows = await client.publicHoliday.findMany({
    where: { companyId, date: { gte: dayKeyFromYmd(fromYmd), lt: dayKeyFromYmd(addDaysYmd(toYmd, 1)) } },
    select: { date: true },
  });
  return new Set(rows.map((row) => ymdFromDayKey(row.date)));
}

/** Holidays of several companies in one query, keyed by company id. */
export async function loadHolidayYmdsByCompany(companyIds: string[], fromYmd: string, toYmd: string): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (companyIds.length === 0) return out;
  const rows = await db.publicHoliday.findMany({
    where: { companyId: { in: companyIds }, date: { gte: dayKeyFromYmd(fromYmd), lt: dayKeyFromYmd(addDaysYmd(toYmd, 1)) } },
    select: { companyId: true, date: true },
  });
  for (const row of rows) {
    const set = out.get(row.companyId) ?? new Set<string>();
    set.add(ymdFromDayKey(row.date));
    out.set(row.companyId, set);
  }
  return out;
}

/** Number of calendar days from start to end inclusive that are not public holidays. */
export function countNonHolidayDays(startYmd: string, endYmd: string, holidayYmds: ReadonlySet<string>): number {
  let count = 0;
  for (let ymd = startYmd; ymd <= endYmd; ymd = addDaysYmd(ymd, 1)) {
    if (!holidayYmds.has(ymd)) count++;
  }
  return count;
}
