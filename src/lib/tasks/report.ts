/**
 * Task performance report for a period, grouped by employee, directorate,
 * branch or department, limited to what the viewer's task scope covers.
 * Counts tasks assigned in the period (by creation date, company time zone).
 */
import ExcelJS from "exceljs";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { addDaysYmd, isYmd, tenantDayBounds, tenantToday } from "@/lib/time/tenant-time";
import { loadTaskScopes, mergeScopes, teamTaskWhere, type TaskActor } from "./access";
import { OPEN_TASK_STATUSES, WORKING_TASK_STATUSES } from "./workflow";

export const REPORT_GROUPS = ["employee", "division", "branch", "department"] as const;
export type ReportGroup = (typeof REPORT_GROUPS)[number];

export interface ReportRow {
  key: string;
  label: string;
  /** Employee code, for employee rows. */
  code?: string;
  assigned: number;
  completed: number;
  notCompleted: number;
  cancelled: number;
  open: number;
  overdue: number;
  onTime: number;
  late: number;
  changesRequested: number;
  /** completed ÷ (assigned − cancelled), 0..1 */
  completionRate: number | null;
  /** onTime ÷ completed, 0..1 */
  onTimeRate: number | null;
  /** Average hours from assignment to approval, completed tasks only. */
  avgHours: number | null;
}

export interface ReportInput {
  from?: string;
  to?: string;
  groupBy?: string;
  divisionId?: string;
  branchId?: string;
  departmentId?: string;
}

function emptyRow(key: string, label: string, code?: string): ReportRow & { hours: number[] } {
  return { key, label, code, assigned: 0, completed: 0, notCompleted: 0, cancelled: 0, open: 0, overdue: 0, onTime: 0, late: 0, changesRequested: 0, completionRate: null, onTimeRate: null, avgHours: null, hours: [] };
}

function finish(row: ReturnType<typeof emptyRow>): ReportRow {
  const { hours, ...rest } = row;
  const base = row.assigned - row.cancelled;
  return {
    ...rest,
    completionRate: base > 0 ? row.completed / base : null,
    onTimeRate: row.completed > 0 ? row.onTime / row.completed : null,
    avgHours: hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null,
  };
}

/** Null when the viewer has no team scope. */
export async function taskReport(actor: TaskActor, input: ReportInput, now: Date = new Date()) {
  const scopes = await loadTaskScopes(actor);
  const base = teamTaskWhere(mergeScopes(scopes.view, scopes.manage));
  if (!base) return null;
  const timeZone = await getCompanyTimeZone(actor.companyId);
  const today = tenantToday(timeZone, now).ymd;
  const from = isYmd(input.from) ? input.from : `${today.slice(0, 8)}01`;
  const to = isYmd(input.to) && input.to >= from ? input.to : today;
  const groupBy: ReportGroup = (REPORT_GROUPS as readonly string[]).includes(input.groupBy ?? "") ? (input.groupBy as ReportGroup) : "employee";

  const and: Prisma.TaskWhereInput[] = [
    { companyId: actor.companyId, isChecklist: false },
    base,
    { createdAt: { gte: tenantDayBounds(from, timeZone).start, lt: tenantDayBounds(addDaysYmd(to, 0), timeZone).end } },
  ];
  if (input.divisionId) and.push({ divisionId: input.divisionId });
  if (input.branchId) and.push({ branchId: input.branchId });
  if (input.departmentId) and.push({ departmentId: input.departmentId });

  const tasks = await db.task.findMany({
    where: { AND: and },
    select: {
      id: true, status: true, dueAt: true, createdAt: true, completedAt: true, divisionId: true, branchId: true, departmentId: true,
      assignee: { select: { id: true, fullName: true, arabicName: true, employeeCode: true } },
    },
    take: 20000,
  });
  const changeCounts = tasks.length
    ? await db.taskEvent.groupBy({ by: ["taskId"], where: { companyId: actor.companyId, type: "CHANGES_REQUESTED", taskId: { in: tasks.map((t) => t.id) } }, _count: { _all: true } })
    : [];
  const changesByTask = new Map(changeCounts.map((row) => [row.taskId, row._count._all]));

  const nameMaps = await Promise.all([
    db.division.findMany({ where: { companyId: actor.companyId }, select: { id: true, name: true } }),
    db.branch.findMany({ where: { companyId: actor.companyId }, select: { id: true, name: true } }),
    db.department.findMany({ where: { companyId: actor.companyId }, select: { id: true, name: true } }),
  ]);
  const [divisionNames, branchNames, departmentNames] = nameMaps.map((rows) => new Map(rows.map((row) => [row.id, row.name])));

  const rows = new Map<string, ReturnType<typeof emptyRow>>();
  const total = emptyRow("total", "");
  for (const task of tasks) {
    let key: string;
    let label: string;
    let code: string | undefined;
    if (groupBy === "employee") {
      key = task.assignee.id;
      label = task.assignee.arabicName || task.assignee.fullName;
      code = task.assignee.employeeCode;
    } else {
      const id = groupBy === "division" ? task.divisionId : groupBy === "branch" ? task.branchId : task.departmentId;
      key = id ?? "none";
      label = id ? ((groupBy === "division" ? divisionNames : groupBy === "branch" ? branchNames : departmentNames).get(id) ?? "—") : "";
    }
    const row = rows.get(key) ?? emptyRow(key, label, code);
    rows.set(key, row);
    for (const target of [row, total]) {
      target.assigned++;
      if (task.status === "COMPLETED") {
        target.completed++;
        const late = task.dueAt && task.completedAt && task.completedAt > task.dueAt;
        if (late) target.late++;
        else target.onTime++;
        if (task.completedAt) target.hours.push((task.completedAt.getTime() - task.createdAt.getTime()) / 3_600_000);
      } else if (task.status === "NOT_COMPLETED") target.notCompleted++;
      else if (task.status === "CANCELLED") target.cancelled++;
      if ((OPEN_TASK_STATUSES as readonly string[]).includes(task.status)) target.open++;
      if (task.dueAt && task.dueAt < now && (WORKING_TASK_STATUSES as readonly string[]).includes(task.status)) target.overdue++;
      target.changesRequested += changesByTask.get(task.id) ?? 0;
    }
  }
  const list = [...rows.values()].map(finish).sort((a, b) => b.assigned - a.assigned || a.label.localeCompare(b.label));
  return { from, to, groupBy, rows: list, total: finish(total), truncated: tasks.length >= 20000, timeZone };
}

const LABELS = {
  ar: { employee: "الموظف", division: "الإدارة", branch: "الفرع", department: "القسم", code: "الكود", assigned: "اتسندت", completed: "تمت", notCompleted: "ما تمتش", cancelled: "اتلغت", open: "مفتوحة", overdue: "متأخرة الآن", onTime: "في المعاد", late: "متأخرة عن المعاد", changesRequested: "طلبات تعديل", completionRate: "نسبة الإنجاز", onTimeRate: "نسبة الالتزام بالمعاد", avgHours: "متوسط الوقت (ساعة)", total: "الإجمالي", none: "غير محدد", sheet: "تقرير المهام", period: "الفترة" },
  en: { employee: "Employee", division: "Directorate", branch: "Branch", department: "Department", code: "Code", assigned: "Assigned", completed: "Done", notCompleted: "Not done", cancelled: "Cancelled", open: "Open", overdue: "Overdue now", onTime: "On time", late: "Late", changesRequested: "Change requests", completionRate: "Completion rate", onTimeRate: "On-time rate", avgHours: "Avg time (hours)", total: "Total", none: "Not set", sheet: "Task report", period: "Period" },
} as const;

export async function taskReportWorkbook(report: NonNullable<Awaited<ReturnType<typeof taskReport>>>, locale: "ar" | "en") {
  const L = LABELS[locale];
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(L.sheet, { views: [{ rightToLeft: locale === "ar", state: "frozen", ySplit: 2 }] });
  ws.addRow([`${L.sheet} — ${L.period}: ${report.from} → ${report.to}`]).font = { bold: true, size: 13 };
  const keys = ["assigned", "completed", "notCompleted", "cancelled", "open", "overdue", "onTime", "late", "changesRequested", "completionRate", "onTimeRate", "avgHours"] as const;
  const headers = [L[report.groupBy], ...(report.groupBy === "employee" ? [L.code] : []), ...keys.map((k) => L[k])];
  const header = ws.addRow(headers);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } }; cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; });
  const line = (row: ReportRow, label: string) => [
    label,
    ...(report.groupBy === "employee" ? [row.code ?? ""] : []),
    ...keys.map((k) => {
      const value = row[k];
      if (value === null) return "";
      if (k === "avgHours") return Math.round((value as number) * 10) / 10;
      return value;
    }),
  ];
  for (const row of report.rows) ws.addRow(line(row, row.key === "none" ? L.none : row.label));
  const totalRow = ws.addRow(line(report.total, L.total));
  totalRow.font = { bold: true };
  const offset = report.groupBy === "employee" ? 2 : 1;
  ws.columns.forEach((column, index) => { column.width = index === 0 ? 28 : 14; });
  for (const k of ["completionRate", "onTimeRate"] as const) ws.getColumn(offset + keys.indexOf(k) + 1).numFmt = "0%";
  return Buffer.from(await wb.xlsx.writeBuffer());
}
