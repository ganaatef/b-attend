/** Records absences by themselves: at most hourly while people use the system, and always before payroll. */
import { after } from "next/server";
import { db } from "@/lib/db";
import { addDaysYmd, dayKeyFromYmd, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { markAbsentForPastScheduledDays } from "./engine";
import { unscheduledAbsences } from "./unscheduled-absence";

const EVERY_MS = 60 * 60_000;
const DAYS_BACK = 40;

/** `now: true` skips the hourly limit; `from` looks further back (a payroll period's first day). */
export async function recordAbsences(companyId: string, options: { now?: boolean; from?: Date } = {}): Promise<{ marked: number }> {
  const at = new Date();
  const turn = await db.companySettings.updateMany({
    where: { companyId, autoAbsenceFrom: { not: null }, ...(options.now ? {} : { OR: [{ absenceCheckedAt: null }, { absenceCheckedAt: { lt: new Date(at.getTime() - EVERY_MS) } }] }) },
    data: { absenceCheckedAt: at },
  });
  if (turn.count === 0) return { marked: 0 };
  try {
    const settings = await db.companySettings.findUniqueOrThrow({ where: { companyId }, select: { autoAbsenceFrom: true } });
    const timeZone = await getCompanyTimeZone(companyId);
    const today = tenantYmd(at, timeZone);
    const usual = addDaysYmd(today, -DAYS_BACK);
    const from = options.from && ymdFromDayKey(options.from) < usual ? ymdFromDayKey(options.from) : usual;
    const daysBack = Math.min(120, Math.round((dayKeyFromYmd(today).getTime() - dayKeyFromYmd(from).getTime()) / 86_400_000));
  
    const planned = await markAbsentForPastScheduledDays({ companyId, daysBack, after: tenantYmd(settings.autoAbsenceFrom!, timeZone) });
    const days = await unscheduledAbsences(companyId, from, addDaysYmd(today, -1));
    const created = days.length
      ? await db.attendanceDay.createMany({
          data: days.map((d) => ({ companyId, employeeId: d.employeeId, branchId: d.branchId, date: dayKeyFromYmd(d.ymd), status: "ABSENT" as const, exceptionFlags: JSON.stringify(["ABSENT"]) })),
          skipDuplicates: true,
        })
      : { count: 0 };
    return { marked: planned.marked + created.count };
  } catch (error) {
    // Claim is made before work to throttle concurrent callers. A failed
    // generation must not suppress the next retry for an hour. Only release
    // our own checkpoint so a newer forced run is never accidentally reset.
    try {
      await db.companySettings.updateMany({ where: { companyId, absenceCheckedAt: at }, data: { absenceCheckedAt: null } });
    } catch (resetError) {
      console.error("[attendance] failed to release absence checkpoint", resetError);
    }
    throw error;
  }
}

/** After the page is sent, so nobody waits for it. */
export function recordAbsencesSoon(companyId: string) {
  try {
    after(async () => {
      try { await recordAbsences(companyId); } catch (error) { console.error("[attendance] recording absences failed", error); }
    });
  } catch {
    // Outside a request (tests, scripts).
  }
}
