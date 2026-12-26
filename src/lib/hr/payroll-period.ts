/**
 * The days a payroll month covers. Each company closes on its own day: on the
 * last day of the month (the default), or on the 20th, 25th, 30th... December
 * closed on the 25th runs from 26 November to 25 December. A run keeps the
 * days it was made with, and the next one starts the day after, so changing
 * the closing day never counts a day twice or drops one.
 */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { dayKeyFromYmd, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

const DAY = 86_400_000;
export type PayrollPeriod = { start: Date; end: Date };

/** 0 = the last day of the month. */
export function isCloseDay(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= 30;
}

/** Day key the month closes on; a day the month doesn't have is its last day. */
export function closingKey(year: number, month: number, closeDay: number): Date {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, closeDay > 0 ? Math.min(closeDay, last) : last));
}

export function plannedPeriod(year: number, month: number, closeDay: number): PayrollPeriod {
  return { start: new Date(closingKey(year, month - 1, closeDay).getTime() + DAY), end: closingKey(year, month, closeDay) };
}

/** The period of a stored run; runs made before closing days existed cover their calendar month. */
export function runPeriod(run: { year: number; month: number; periodStart: Date | null; periodEnd: Date | null }): PayrollPeriod {
  return run.periodStart && run.periodEnd ? { start: run.periodStart, end: run.periodEnd } : plannedPeriod(run.year, run.month, 0);
}

export async function payrollPeriod(companyId: string, year: number, month: number, client: Prisma.TransactionClient = db): Promise<PayrollPeriod> {
  const before = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const [settings, runs] = await Promise.all([
    client.companySettings.findUnique({ where: { companyId }, select: { payrollCloseDay: true } }),
    client.payrollRun.findMany({ where: { companyId, status: { not: "CANCELLED" }, OR: [{ year, month }, before] }, select: { year: true, month: true, periodStart: true, periodEnd: true } }),
  ]);
  const own = runs.find((r) => r.year === year && r.month === month);
  if (own) return runPeriod(own);
  const planned = plannedPeriod(year, month, settings?.payrollCloseDay ?? 0);
  const previous = runs.find((r) => r.year === before.year && r.month === before.month);
  if (!previous) return planned;
  const start = new Date(runPeriod(previous).end.getTime() + DAY);
  return start <= planned.end ? { start, end: planned.end } : planned;
}

/** The payroll month a date falls in: with closing on the 25th, 27 December is January. */
export async function payrollMonthOf(companyId: string, now: Date = new Date()): Promise<{ year: number; month: number; ymd: string }> {
  const [settings, timeZone] = await Promise.all([db.companySettings.findUnique({ where: { companyId }, select: { payrollCloseDay: true } }), getCompanyTimeZone(companyId)]);
  const ymd = tenantYmd(now, timeZone);
  const [year, month] = ymd.split("-").map(Number);
  // This month's end as its own run has it, else as the closing day says.
  const today = dayKeyFromYmd(ymd);
  const run = await db.payrollRun.findFirst({ where: { companyId, year, month, status: { not: "CANCELLED" } }, select: { year: true, month: true, periodStart: true, periodEnd: true } });
  const later = today > (run ? runPeriod(run).end : closingKey(year, month, settings?.payrollCloseDay ?? 0));
  return !later ? { year, month, ymd } : month === 12 ? { year: year + 1, month: 1, ymd } : { year, month: month + 1, ymd };
}

export const periodYmd = (p: PayrollPeriod) => ({ from: ymdFromDayKey(p.start), to: ymdFromDayKey(p.end) });

/** Use stored periods (including custom cutoffs), not the calendar month guessed
 * from a date. Safe for historical runs made before periodStart/periodEnd.
 * This check is a guard against editing already-closed runs; it does not
 * replace the shared lock required for simultaneous payroll approval/mutations.
 */
export async function hasClosedPayrollRange(companyId: string, start: Date, end: Date, client: Prisma.TransactionClient = db): Promise<boolean> {
  const runs = await client.payrollRun.findMany({ where: { companyId, status: { in: ["APPROVED", "LOCKED"] } }, select: { year: true, month: true, periodStart: true, periodEnd: true } });
  return runs.some(run => { const p = runPeriod(run); return p.start <= end && p.end >= start; });
}
