/** Days inside a leave request on which the employee clocked in: approving turns them into leave days, so the manager confirms first. */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { dayKeyFromYmd, formatDayKey, isYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

export const WORKED_DURING_LEAVE = "The employee clocked in during this leave";

export async function workedLeaveDays(companyId: string, leaves: Array<{ id: string; employeeId: string; startDate: Date; endDate: Date }>, client: Prisma.TransactionClient = db): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  // Nobody has clocked in on a day that has not come yet.
  const past = leaves.filter((leave) => leave.startDate.getTime() <= Date.now() + 86_400_000);
  if (past.length === 0) return result;
  const worked = await client.attendanceDay.findMany({
    where: {
      companyId, employeeId: { in: [...new Set(past.map((l) => l.employeeId))] }, actualClockIn: { not: null }, status: { notIn: ["LEAVE", "HOLIDAY", "HOLIDAY_WORK"] },
      date: { gte: new Date(Math.min(...past.map((l) => l.startDate.getTime()))), lte: new Date(Math.max(...past.map((l) => l.endDate.getTime()))) },
    },
    select: { employeeId: true, date: true }, orderBy: { date: "asc" },
  });
  for (const leave of past) {
    const days = worked.filter((d) => d.employeeId === leave.employeeId && d.date >= leave.startDate && d.date <= leave.endDate).map((d) => ymdFromDayKey(d.date));
    if (days.length) result.set(leave.id, days);
  }
  return result;
}

/** The dates of a leave asked for through the general requests form. */
export function legacyLeaveRange(request: { id: string; employeeId: string; date: Date | null; requestedData: string | null }) {
  const startDate = request.date ?? new Date(0);
  let to: unknown = null;
  try { to = request.requestedData ? JSON.parse(request.requestedData).dateTo : null; } catch { /* One day. */ }
  const endDate = typeof to === "string" && isYmd(to) ? dayKeyFromYmd(to) : startDate;
  return { id: request.id, employeeId: request.employeeId, startDate, endDate: endDate < startDate ? startDate : endDate };
}

/** The same days as readable text, by leave id. */
export async function workedDayLabels(companyId: string, leaves: Parameters<typeof workedLeaveDays>[1], locale: string): Promise<Map<string, string>> {
  const arabic = locale.startsWith("ar");
  const days = await workedLeaveDays(companyId, leaves);
  return new Map([...days].map(([id, list]) => [id, list.map((ymd) => formatDayKey(dayKeyFromYmd(ymd), arabic ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long" })).join(arabic ? "، " : ", ")]));
}
