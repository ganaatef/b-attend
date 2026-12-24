/** Is this a day the employee is not expected at work? A punch that day means they came in. */
import { db } from "@/lib/db";
import { dayKeyFromYmd, tenantDayBounds } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { loadHolidayYmds } from "./holidays";
import { effectiveDayType } from "./work-rules";

export async function isDayOff(companyId: string, employeeId: string, ymd: string): Promise<boolean> {
  const key = dayKeyFromYmd(ymd);
  const { start, end } = tenantDayBounds(ymd, await getCompanyTimeZone(companyId));
  const [employee, schedules, leave, punch, holidayYmds] = await Promise.all([
    db.employee.findFirst({ where: { id: employeeId, companyId }, select: { weeklyDaysOff: true, dailyWorkMinutes: true, defaultShiftPolicy: { select: { weekendDays: true, overtimeStartsAfterMinutes: true } } } }),
    db.schedule.findMany({ where: { companyId, employeeId, date: key }, select: { status: true } }),
    db.leaveRequest.findFirst({ where: { companyId, employeeId, status: "APPROVED", startDate: { lte: key }, endDate: { gte: key } }, select: { id: true } }),
    db.punch.findFirst({ where: { companyId, employeeId, status: { not: "REJECTED" }, timestamp: { gte: start, lt: end } }, select: { id: true } }),
    loadHolidayYmds(companyId, ymd, ymd),
  ]);
  if (!employee || punch) return false;
  if (leave) return true;
  if (schedules.length > 0) return schedules.every((s) => s.status === "OFF" || s.status === "LEAVE" || s.status === "CANCELLED");
  return effectiveDayType({ ymd, hasSchedule: false, employee, policy: employee.defaultShiftPolicy, holidayYmds }) !== "WORKDAY";
}
