/**
 * The team's recorded overtime for a month, for HR and managers. It is the
 * same whether the company pays overtime or only follows it internally.
 */
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { payrollMonthOf, payrollPeriod, periodYmd } from "@/lib/hr/payroll-period";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

export async function overtimeLog(actor: { companyId: string; userId: string; role: string }, monthParam?: string | null) {
  const { companyId } = actor;
  const scopes = await getPermissionAccessScopes({ companyId, userId: actor.userId, legacyRole: actor.role, permission: "attendance.team.view" });
  if (!hasTeamAccess(scopes)) return null;
  const now = await payrollMonthOf(companyId);
  const current = `${now.year}-${String(now.month).padStart(2, "0")}`;
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam ?? "") ? monthParam! : current;
  const [year, m] = month.split("-").map(Number);
  const period = await payrollPeriod(companyId, year, m);
  const { start, end } = period;
  const [settings, days, approved] = await Promise.all([
    db.companySettings.findUnique({ where: { companyId }, select: { overtimeEnabled: true, overtimeMinMinutes: true } }),
    db.attendanceDay.findMany({
      where: { companyId, date: { gte: start, lte: end }, overtimeMinutes: { gt: 0 }, employee: { deletedAt: null, ...teamEmployeeScopeWhere(scopes) } },
      select: { employeeId: true, date: true, overtimeMinutes: true, employee: { select: { fullName: true, arabicName: true, employeeCode: true, branch: { select: { name: true } } } } },
      orderBy: { date: "asc" },
    }),
    db.approvalRequest.findMany({ where: { companyId, type: "OVERTIME", status: "APPROVED", date: { gte: start, lte: end } }, select: { employeeId: true, approvedMinutes: true } }),
  ]);
  const minimum = settings?.overtimeMinMinutes ?? 30;
  const people = new Map<string, { id: string; name: string; nameEn: string; code: string; branch: string | null; minutes: number; approvedMinutes: number; days: Array<{ date: string; minutes: number }> }>();
  for (const day of days) {
    if (day.overtimeMinutes < minimum) continue;
    const row = people.get(day.employeeId) ?? { id: day.employeeId, name: day.employee.arabicName || day.employee.fullName, nameEn: day.employee.fullName, code: day.employee.employeeCode, branch: day.employee.branch?.name ?? null, minutes: 0, approvedMinutes: 0, days: [] };
    row.minutes += day.overtimeMinutes;
    row.days.push({ date: ymdFromDayKey(day.date), minutes: day.overtimeMinutes });
    people.set(day.employeeId, row);
  }
  for (const request of approved) {
    const row = people.get(request.employeeId);
    if (row) row.approvedMinutes += request.approvedMinutes ?? 0;
  }
  const rows = [...people.values()].sort((a, b) => b.minutes - a.minutes);
  return { month, current, period: periodYmd(period), paid: settings?.overtimeEnabled !== false, totalMinutes: rows.reduce((sum, r) => sum + r.minutes, 0), people: rows };
}
