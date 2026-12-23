/** /print/attendance/[employeeId]?month=YYYY-MM — one employee's monthly attendance report (PDF). */
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { PrintRows, PrintShell } from "@/components/print/PrintShell";
import { getStatusLabel } from "@/lib/status-labels";
import { payrollMonthOf, payrollPeriod } from "@/lib/hr/payroll-period";
import { formatDayKey, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("print");
  return { title: t("attendanceTitle"), robots: { index: false } };
}

const hm = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.round(minutes % 60)).padStart(2, "0")}`;

export default async function PrintAttendancePage({ params, searchParams }: { params: Promise<{ employeeId: string }>; searchParams: Promise<{ month?: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const companyId = session.tenantId;
  const employee = await db.employee.findFirst({
    where: { id: (await params).employeeId, companyId, deletedAt: null },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, userId: true, branchId: true, departmentId: true, branch: { select: { name: true } }, tenant: { select: { name: true } } },
  });
  if (!employee) return <NoAccess />;
  if (employee.userId !== session.sub) {
    const allowed = await evaluatePermission({ companyId, userId: session.sub, legacyRole: session.role, permission: "attendance.team.view", scope: { branchId: employee.branchId, departmentId: employee.departmentId, targetEmployeeId: employee.id, targetUserId: employee.userId } });
    if (!allowed.allowed) return <NoAccess />;
  }
  const timeZone = await getCompanyTimeZone(companyId);
  const { month } = await searchParams;
  const [y, m] = /^\d{4}-\d{2}$/.test(month ?? "") ? month!.split("-").map(Number) : await payrollMonthOf(companyId).then((c) => [c.year, c.month]);
  const { start, end } = await payrollPeriod(companyId, y, m);
  const days = await db.attendanceDay.findMany({
    where: { companyId, employeeId: employee.id, date: { gte: start, lte: end } },
    orderBy: { date: "asc" },
    select: { date: true, status: true, actualClockIn: true, actualClockOut: true, workedMinutes: true, lateMinutes: true, overtimeMinutes: true },
  });
  const locale = await getLocale();
  const t = await getTranslations("print");
  const lc = locale === "ar" ? "ar-EG" : "en-GB";
  const time = (d: Date | null) => (d ? d.toLocaleTimeString(lc, { timeZone, hour: "2-digit", minute: "2-digit" }) : "—");
  const count = (...s: string[]) => days.filter((d) => s.includes(d.status)).length;
  const name = (locale === "ar" ? employee.arabicName : null) || employee.fullName;
  const period = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(lc, { month: "long", year: "numeric", timeZone: "UTC" }) + ` (${formatDayKey(start, lc, { day: "numeric", month: "numeric" })} – ${formatDayKey(end, lc, { day: "numeric", month: "numeric" })})`;
  return (
    <PrintShell locale={locale} companyName={employee.tenant.name} title={t("attendanceTitle")} subtitle={`${name} · #${employee.employeeCode} · ${period}`} printLabel={t("download")} printHint={t("downloadHint")}>
      <section className="mb-4 grid grid-cols-2 gap-x-8 rounded-lg border border-neutral-200 p-3">
        <PrintRows rows={[[t("presentDays"), count("ON_TIME", "LATE", "OVERTIME", "EARLY_LEAVE", "LATE_AND_EARLY_LEAVE", "REST_DAY_WORK", "HOLIDAY_WORK", "NO_SCHEDULE")], [t("absentDays"), count("ABSENT")], [t("leaveDays"), count("LEAVE")]]} />
        <PrintRows rows={[[t("workedHours"), hm(days.reduce((s, d) => s + d.workedMinutes, 0))], [t("lateMinutes"), days.reduce((s, d) => s + d.lateMinutes, 0)], [t("overtimeHours"), hm(days.reduce((s, d) => s + d.overtimeMinutes, 0))]]} />
      </section>
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="bg-[#0B2545] text-white">
            {["date", "status", "in", "out", "worked", "lateCol", "overtimeCol"].map((c) => <th key={c} className="p-1.5 text-start">{t(c)}</th>)}
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const ymd = ymdFromDayKey(d.date);
            return (
              <tr key={ymd} className={`border-b border-neutral-200 ${d.status === "ABSENT" ? "bg-red-50" : ""}`}>
                <td className="p-1.5">{new Date(`${ymd}T12:00:00Z`).toLocaleDateString(lc, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</td>
                <td className="p-1.5">{getStatusLabel(d.status, locale)}</td>
                <td className="p-1.5 tabular-nums">{time(d.actualClockIn)}</td>
                <td className="p-1.5 tabular-nums">{time(d.actualClockOut)}</td>
                <td className="p-1.5 tabular-nums">{d.workedMinutes ? hm(d.workedMinutes) : "—"}</td>
                <td className="p-1.5 tabular-nums">{d.lateMinutes || "—"}</td>
                <td className="p-1.5 tabular-nums">{d.overtimeMinutes ? hm(d.overtimeMinutes) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {days.length === 0 && <p className="mt-4 text-neutral-500">{t("noDays")}</p>}
    </PrintShell>
  );
}
