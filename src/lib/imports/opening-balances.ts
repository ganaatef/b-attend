/**
 * Opening balances for a company moving to the system: leave days each person
 * has left, and advances still owed. A file is saved whole or not at all.
 */
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { ensureDefaultLeaveTypes, ensureLeaveBalances, lockEmployeeLeave } from "@/lib/hr/leave-balances";
import { tryPayrollMutationLock } from "@/lib/hr/payroll-guard";
import { leaveTypeArabicName, yearDayKeyRange } from "@/lib/hr/leave-rules";
import { MAX_ADVANCE_AMOUNT, defaultDeductMonth, deductMonthInputValue, parseDeductMonth } from "@/lib/hr/salary-advance-rules";
import { tenantToday, resolveTimeZone } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { codeIndex, findColumns, latinDigits, norm, parseDay, readSheet, workbook, type SheetError } from "./sheet";

export type BalanceKind = "leave" | "advances";
export type BalanceRowError = "NO_EMPLOYEE" | "TYPE_NOT_FOUND" | "DAYS_INVALID" | "AMOUNT_INVALID" | "INSTALMENTS_INVALID" | "MONTH_INVALID" | "DUPLICATE" | "ALREADY_IMPORTED";
export interface BalanceRow {
  row: number;
  code: string;
  employeeId: string | null;
  name: string;
  arabicName: string | null;
  /** Leave type name, or the first deduction month. */
  detail: string;
  value: number;
  /** Leave: the balance now. Advances: how many monthly deductions. */
  extra: number | null;
  leaveTypeId?: string;
  version?: string | null;
  errors: BalanceRowError[];
}
export interface BalancePreview { ok: boolean; fileError?: SheetError; rows: BalanceRow[]; errorCount: number; year?: number; revision?: string; priorPending?: number }

const MAX_ROWS = 2000;
const BALANCE_SELECT = { employeeId: true, leaveTypeId: true, openingBalance: true, accrued: true, used: true, pending: true, remaining: true } as const;
function balanceVersion(balance: { openingBalance: number; accrued: number; used: number; pending: number; remaining: number } | null | undefined): string | null {
  return balance ? JSON.stringify([balance.openingBalance, balance.accrued, balance.used, balance.pending, balance.remaining]) : null;
}
function leaveRevision(year: number, rows: BalanceRow[], priorPending: number) {
  return createHash("sha256").update(JSON.stringify([year, priorPending, rows.map(r => [r.employeeId, r.leaveTypeId, r.value, r.extra, r.version])])).digest("hex");
}
/** Marks advances that came from a file, so the same file is not added twice. */
export const OPENING_ADVANCE_REASON = "رصيد سلفة سابق";

const CODE = ["كود الموظف", "كود", "رقم الموظف", "employee code", "code", "employee id"];
const LEAVE = { code: CODE, type: ["نوع الاجازة", "leave type", "type"], days: ["الايام المتبقية", "الرصيد المتبقي", "الرصيد", "days left", "remaining days", "balance"] };
const ADVANCE = { code: CODE, amount: ["المبلغ المتبقي", "المبلغ", "amount left", "remaining amount", "amount"], months: ["عدد الاقساط", "الاقساط", "instalments", "installments"], from: ["اول شهر خصم", "شهر الخصم", "first deduction month", "deduct month"] };

const number = (raw: string) => { const text = latinDigits(raw).replace(/[,٬\s]/g, "").replace("٫", "."); return /^\d+(\.0+)?$/.test(text) ? Number(text) : NaN; };

async function people(companyId: string) {
  return db.employee.findMany({ where: { companyId, deletedAt: null, status: "ACTIVE" }, select: { id: true, employeeCode: true, fullName: true, arabicName: true }, orderBy: { employeeCode: "asc" } });
}

export async function previewBalances(companyId: string, kind: BalanceKind, data: Uint8Array): Promise<BalancePreview> {
  const fail = (fileError: SheetError): BalancePreview => ({ ok: false, fileError, rows: [], errorCount: 0 });
  const sheet = await readSheet(data);
  if (!sheet.ok) return fail(sheet.code);
  const find = codeIndex(await people(companyId));
  const rows: BalanceRow[] = [];
  const seen = new Set<string>();
  const base = (row: number, code: string): BalanceRow => {
    const e = find(code);
    return { row, code, employeeId: e?.id ?? null, name: e?.fullName ?? "", arabicName: e?.arabicName ?? null, detail: "", value: 0, extra: null, errors: e ? [] : ["NO_EMPLOYEE"] };
  };

  if (kind === "leave") {
    const head = findColumns(sheet.rows, LEAVE, (f) => f.has("code") && f.has("type") && f.has("days"));
    if (!head) return fail("HEADERS_NOT_FOUND");
    const types = await db.leaveType.findMany({ where: { companyId, active: true }, select: { id: true, name: true, code: true, annualAllowanceDays: true } });
    const typeMap = new Map<string, (typeof types)[number]>();
    for (const type of types) for (const name of [type.name, type.code, leaveTypeArabicName(type)]) if (name) typeMap.set(norm(name), type);
    const year = Number(tenantToday(await getCompanyTimeZone(companyId)).ymd.slice(0, 4));
    const balances = new Map((await db.leaveBalance.findMany({ where: { companyId, year }, select: BALANCE_SELECT })).map((b) => [`${b.employeeId}|${b.leaveTypeId}`, b]));
    for (const line of sheet.rows.slice(head.index + 1)) {
      const at = (k: keyof typeof LEAVE) => line.cells[head.col[k]!] ?? "";
      if (at("days") === "") continue; // left empty in the filled-in template: no change
      const row = base(line.row, at("code"));
      const type = typeMap.get(norm(at("type")));
      row.detail = at("type");
      row.value = number(at("days"));
      // Types without a yearly allowance have no balance to set.
      if (!type || type.annualAllowanceDays <= 0) row.errors.push("TYPE_NOT_FOUND");
      if (!(row.value >= 0 && row.value <= 365)) { row.errors.push("DAYS_INVALID"); row.value = 0; }
      if (row.employeeId && type) {
        const key = `${row.employeeId}|${type.id}`;
        if (seen.has(key)) row.errors.push("DUPLICATE");
        seen.add(key);
        row.leaveTypeId = type.id;
        const balance = balances.get(key);
        row.extra = balance?.remaining ?? type.annualAllowanceDays;
        row.version = balanceVersion(balance);
      }
      rows.push(row);
    }
    if (rows.length === 0) return fail("NO_ROWS");
    if (rows.length > MAX_ROWS) return fail("TOO_MANY_ROWS");
    const errorCount = rows.filter(r => r.errors.length).length;
    const priorPending = await db.leaveRequest.count({ where: { companyId, employeeId: { in: [...new Set(rows.flatMap(r => r.employeeId ? [r.employeeId] : []))] }, status: "PENDING", startDate: { lt: yearDayKeyRange(year).gte } } });
    return { ok: errorCount === 0, rows, errorCount, year, revision: leaveRevision(year, rows, priorPending), priorPending };
  } else {
    const head = findColumns(sheet.rows, ADVANCE, (f) => f.has("code") && f.has("amount"));
    if (!head) return fail("HEADERS_NOT_FOUND");
    const next = deductMonthInputValue(defaultDeductMonth(tenantToday(await getCompanyTimeZone(companyId)).ymd));
    const imported = new Set((await db.salaryAdvance.findMany({ where: { companyId, reason: OPENING_ADVANCE_REASON, status: { not: "REJECTED" } }, select: { employeeId: true } })).map((a) => a.employeeId));
    for (const line of sheet.rows.slice(head.index + 1)) {
      const at = (k: keyof typeof ADVANCE) => (head.col[k] === undefined ? "" : line.cells[head.col[k]!] ?? "");
      if (at("amount") === "") continue;
      const row = base(line.row, at("code"));
      row.value = number(at("amount"));
      if (!(row.value > 0 && row.value <= MAX_ADVANCE_AMOUNT)) { row.errors.push("AMOUNT_INVALID"); row.value = 0; }
      row.extra = at("months") ? number(at("months")) : 1;
      if (!(row.extra >= 1 && row.extra <= 36) || row.extra > Math.max(row.value, 1)) { row.errors.push("INSTALMENTS_INVALID"); row.extra = 1; }
      const text = latinDigits(at("from")).trim();
      const month = text ? (/^\d{4}-\d{1,2}$/.test(text) ? text.replace(/-(\d)$/, "-0$1") : /^\d{1,2}[/-]\d{4}$/.test(text) ? text.replace(/^(\d{1,2})[/-](\d{4})$/, (_, m, y) => `${y}-${m.padStart(2, "0")}`) : parseDay(text)?.slice(0, 7) ?? "") : next;
      if (!parseDeductMonth(month)) row.errors.push("MONTH_INVALID");
      row.detail = month || text;
      if (row.employeeId) {
        if (seen.has(row.employeeId)) row.errors.push("DUPLICATE");
        if (imported.has(row.employeeId)) row.errors.push("ALREADY_IMPORTED");
        seen.add(row.employeeId);
      }
      rows.push(row);
    }
  }
  if (rows.length === 0) return fail("NO_ROWS");
  if (rows.length > MAX_ROWS) return fail("TOO_MANY_ROWS");
  const errorCount = rows.filter((r) => r.errors.length).length;
  return { ok: errorCount === 0, rows, errorCount };
}

/** The amount in whole pounds per month; the first months take the odd pounds. */
export function splitInstalments(amount: number, months: number): number[] {
  const each = Math.floor(amount / months), odd = amount - each * months;
  return Array.from({ length: months }, (_, i) => each + (i < odd ? 1 : 0));
}

export async function commitBalances(companyId: string, kind: BalanceKind, rows: BalanceRow[], actorId: string, leaveReview?: { year: number; revision: string; priorPending: number; actorEmail: string; reason?: string }): Promise<number> {
  if (rows.some((r) => r.errors.length || !r.employeeId)) throw new Error("INVALID_ROWS");
  if (kind === "leave") {
    if (!leaveReview || leaveReview.revision !== leaveRevision(leaveReview.year, rows, leaveReview.priorPending)) throw new Error("LEAVE_PREVIEW_CHANGED");
    await db.$transaction(async (tx) => {
      // Same order as leave requests: company payroll gate, then employee locks.
      if (!await tryPayrollMutationLock(tx, companyId)) throw new Error("PAYROLL_BUSY");
      const ids = [...new Set(rows.map(r => r.employeeId!))].sort();
      for (const id of ids) await lockEmployeeLeave(tx, companyId, id);
      const settings = await tx.companySettings.findUnique({ where: { companyId }, select: { timezone: true } });
      const year = Number(tenantToday(resolveTimeZone(settings?.timezone)).ymd.slice(0, 4));
      if (year !== leaveReview.year) throw new Error("LEAVE_PREVIEW_CHANGED");
      const priorPending = await tx.leaveRequest.count({ where: { companyId, employeeId: { in: ids }, status: "PENDING", startDate: { lt: yearDayKeyRange(year).gte } } });
      if (priorPending !== leaveReview.priorPending) throw new Error("LEAVE_PREVIEW_CHANGED");
      const staffCount = await tx.employee.count({ where: { companyId, id: { in: ids }, deletedAt: null, status: "ACTIVE" } });
      if (staffCount !== ids.length) throw new Error("LEAVE_PREVIEW_CHANGED");
      const types = await tx.leaveType.findMany({ where: { companyId, active: true, id: { in: rows.map(r => r.leaveTypeId!) }, annualAllowanceDays: { gt: 0 } }, select: { id: true, annualAllowanceDays: true } });
      const typeMap = new Map(types.map(t => [t.id, t.annualAllowanceDays]));
      const existing = await tx.leaveBalance.findMany({ where: { companyId, employeeId: { in: ids }, year }, select: BALANCE_SELECT });
      const current = new Map(existing.map(b => [`${b.employeeId}|${b.leaveTypeId}`, b]));
      for (const r of rows) {
        const b = current.get(`${r.employeeId}|${r.leaveTypeId}`);
        if (!typeMap.has(r.leaveTypeId!) || balanceVersion(b) !== r.version || (b?.remaining ?? typeMap.get(r.leaveTypeId!)) !== r.extra) throw new Error("LEAVE_PREVIEW_CHANGED");
      }
      await ensureLeaveBalances(companyId, ids, year, tx);
      const auditRows: Array<{ employeeId: string | null; leaveTypeId: string | undefined; before: number; after: number; used: number; pending: number }> = [];
      for (const r of rows) {
        const where = { companyId_employeeId_leaveTypeId_year: { companyId, employeeId: r.employeeId!, leaveTypeId: r.leaveTypeId!, year } };
        const balance = await tx.leaveBalance.findUniqueOrThrow({ where });
        // Protect against an old request without a corresponding balance row.
        if (balance.remaining !== r.extra || (r.version === null && balance.pending !== 0)) throw new Error("LEAVE_PREVIEW_CHANGED");
        if (r.value < balance.pending) throw new Error("LEAVE_PENDING_BALANCE");
        await tx.leaveBalance.update({ where, data: { remaining: r.value, openingBalance: r.value + balance.used - balance.accrued } });
        auditRows.push({ employeeId: r.employeeId, leaveTypeId: r.leaveTypeId, before: balance.remaining, after: r.value, used: balance.used, pending: balance.pending });
      }
      // Same transaction: a missing audit row must not leave an altered entitlement.
      await tx.auditLog.create({ data: { companyId, actorId, actorEmail: leaveReview.actorEmail, action: "LEAVE_BALANCES_IMPORTED", entityType: "LeaveBalance", entityId: companyId, reason: leaveReview.reason, afterData: JSON.stringify({ year, rows: auditRows }) } });
    }, { timeout: 60_000, maxWait: 10_000, isolationLevel: "ReadCommitted" });
    return rows.length;
  }
  const data = rows.flatMap((r) => {
    const first = parseDeductMonth(r.detail)!;
    return splitInstalments(r.value, r.extra ?? 1).map((amount, i) => ({
      companyId, employeeId: r.employeeId!, amount, currency: "EGP", reason: OPENING_ADVANCE_REASON, status: "APPROVED" as const,
      requestedById: actorId, decidedById: actorId, decidedAt: new Date(), deductMonth: new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1)),
    }));
  });
  await db.salaryAdvance.createMany({ data });
  return rows.length;
}

/** Already lists every active employee, so HR only types numbers. */
export async function balancesTemplate(companyId: string, kind: BalanceKind, locale: "ar" | "en"): Promise<Buffer> {
  const ar = locale === "ar";
  const staff = await people(companyId);
  const name = (e: (typeof staff)[number]) => (ar && e.arabicName) || e.fullName;
  const code = { title: ar ? "كود الموظف *" : "Employee code *", width: 16, format: "@" };
  const who = { title: ar ? "الاسم" : "Name", width: 28 };
  if (kind === "leave") {
    await ensureDefaultLeaveTypes(companyId);
    const types = await db.leaveType.findMany({ where: { companyId, active: true, annualAllowanceDays: { gt: 0 } }, select: { name: true, code: true }, orderBy: { name: "asc" } });
    return workbook({
      name: ar ? "أرصدة الإجازات" : "Leave balances", rtl: ar, helpName: ar ? "إرشادات" : "Help",
      headers: [code, who, { title: ar ? "نوع الإجازة *" : "Leave type *", width: 22 }, { title: ar ? "الأيام المتبقية *" : "Days left *", width: 16 }],
      rows: staff.flatMap((e) => types.map((type) => [e.employeeCode, name(e), (ar && leaveTypeArabicName(type)) || type.name, ""])),
      help: ar
        ? ["• اكتب الأيام المتبقية لكل موظف حتى اليوم، بعد خصم ما استخدمه هذه السنة.", "• أيام صحيحة فقط، دون كسور.", "• لا يتغيّر رصيد السطر الذي تُترك خانته فارغة."]
        : ["• Type the days each employee has left today, after what they took this year.", "• Whole days only.", "• A row left empty keeps its balance."],
    });
  }
  return workbook({
    name: ar ? "السلف" : "Advances", rtl: ar, helpName: ar ? "إرشادات" : "Help",
    headers: [code, who, { title: ar ? "المبلغ المتبقي *" : "Amount left *", width: 16 }, { title: ar ? "عدد الأقساط" : "Instalments", width: 14 }, { title: ar ? "أول شهر خصم" : "First deduction month", width: 18, format: "@" }],
    rows: staff.map((e) => [e.employeeCode, name(e), "", "", ""]),
    help: ar
      ? ["• اكتب المبلغ المتبقي على الموظف بالجنيه، واترك سطر من ليست عليه سلفة فارغًا.", "• عدد الأقساط: إذا تُرك فارغًا، يُخصم المبلغ مرة واحدة.", "• أول شهر خصم بالشكل 2027-01. إذا تُرك فارغًا، يُعتمد الشهر التالي."]
      : ["• Type what the employee still owes in EGP; leave the row empty when nothing is owed.", "• Instalments: empty means one deduction.", "• First deduction month as 2027-01; empty means next month."],
  });
}
