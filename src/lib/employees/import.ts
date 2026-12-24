/**
 * Employee import from Excel: the downloadable template, reading an uploaded
 * workbook, and checking every row before anything is saved. Saving is all
 * or nothing (see commitEmployeeImport) so a half-imported sheet never exists.
 */

import ExcelJS from "exceljs";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { employeeCap } from "@/lib/billing/seat-pricing";
import { allocateEmployeeCode, EmployeeCodeRangeFullError } from "@/lib/employee-codes-server";
import { enrollsNewEmployees } from "@/lib/hr/enrollment";
import { tenantToday } from "@/lib/time/tenant-time";

export const IMPORT_MAX_ROWS = 3000;
export const IMPORT_MAX_BYTES = 4 * 1024 * 1024;

const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "DAILY_WORKER", "TEMPORARY", "CONTRACTOR"] as const;
type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
const EMPLOYMENT_AR: Record<EmploymentType, string> = {
  FULL_TIME: "دوام كامل",
  PART_TIME: "دوام جزئي",
  DAILY_WORKER: "عامل يومية",
  TEMPORARY: "مؤقت",
  CONTRACTOR: "متعاقد",
};

/** Template columns, in order. Headers are matched in Arabic or English. */
export const IMPORT_COLUMNS = [
  { key: "fullName", ar: "الاسم الكامل *", en: "Full name *", width: 28 },
  { key: "arabicName", ar: "الاسم بالعربي", en: "Arabic name", width: 24 },
  { key: "employeeCode", ar: "كود الموظف", en: "Employee code", width: 16 },
  { key: "branch", ar: "الفرع *", en: "Branch *", width: 24 },
  { key: "department", ar: "القسم", en: "Department", width: 20 },
  { key: "jobTitle", ar: "المسمى الوظيفي", en: "Job title", width: 20 },
  { key: "phone", ar: "الموبايل", en: "Mobile", width: 16 },
  { key: "email", ar: "الإيميل", en: "Email", width: 26 },
  { key: "employmentType", ar: "نوع التعيين", en: "Employment type", width: 16 },
  { key: "shiftPolicy", ar: "سياسة الوردية", en: "Shift policy", width: 22 },
  { key: "startDate", ar: "تاريخ التعيين", en: "Start date", width: 14 },
  { key: "salary", ar: "المرتب الشهري", en: "Monthly salary", width: 16 },
  { key: "bankName", ar: "البنك", en: "Bank", width: 18 },
  { key: "bankAccount", ar: "رقم الحساب", en: "Account number", width: 26 },
] as const;
type ColumnKey = (typeof IMPORT_COLUMNS)[number]["key"];

export type ImportErrorCode =
  | "NAME_REQUIRED"
  | "BRANCH_REQUIRED"
  | "BRANCH_NOT_FOUND"
  | "DEPARTMENT_NOT_FOUND"
  | "SHIFT_POLICY_NOT_FOUND"
  | "EMPLOYMENT_TYPE_INVALID"
  | "EMAIL_INVALID"
  | "PHONE_INVALID"
  | "DATE_INVALID"
  | "CODE_REQUIRED"
  | "CODE_TAKEN"
  | "CODE_DUPLICATE_IN_FILE"
  | "SALARY_INVALID"
  | "SALARY_REQUIRED"
  | "NO_PAYROLL_PERMISSION"
  | "NO_PERMISSION_FOR_BRANCH";

export type FileErrorCode = "FILE_UNREADABLE" | "FILE_TOO_LARGE" | "NO_ROWS" | "TOO_MANY_ROWS" | "HEADERS_NOT_FOUND" | "SEAT_LIMIT";

export interface ImportRow {
  /** Row number in the sheet, as Excel shows it. */
  row: number;
  fullName: string;
  arabicName: string | null;
  employeeCode: string | null;
  branchId: string | null;
  branchName: string;
  departmentId: string | null;
  departmentName: string | null;
  /** Code will come from the department's number range. */
  autoCode: boolean;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  employmentType: EmploymentType;
  shiftPolicyId: string | null;
  startDate: string | null;
  /** Whole pounds a month; a payroll profile is opened with it. */
  salary: number | null;
  bankName: string | null;
  bankAccount: string | null;
  errors: ImportErrorCode[];
}

export interface ImportPreview {
  ok: boolean;
  fileError?: FileErrorCode;
  rows: ImportRow[];
  validCount: number;
  errorCount: number;
  seatsLeft: number | null;
}

const norm = (value: string) =>
  value.normalize("NFKC").replace(/[\u064B-\u0652]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim().toLowerCase();

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text.trim();
    if ("result" in v && v.result !== undefined && v.result !== null) return String(v.result instanceof Date ? v.result.toISOString().slice(0, 10) : v.result).trim();
    if ("richText" in v && Array.isArray(v.richText)) return v.richText.map((r) => r.text).join("").trim();
    if ("hyperlink" in v && "text" in v) return String(v.text).trim();
  }
  return String(v).trim();
}

/** Arabic-Indic and Persian digits to Latin. */
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

function parseDate(raw: string): string | null | "invalid" {
  if (!raw) return null;
  const s = latinDigits(raw).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // day/month/year, as written in Egypt
  if (m) return valid(+m[3], +m[2], +m[1]);
  return "invalid";
  function valid(y: number, mo: number, d: number) {
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1950 || y > 2100) return "invalid" as const;
    return dt.toISOString().slice(0, 10);
  }
}

function normalizePhone(raw: string): string | null | "invalid" {
  if (!raw) return null;
  const digits = latinDigits(raw).replace(/[\s()-]/g, "");
  if (!/^\+?\d{8,15}$/.test(digits)) return "invalid";
  // Excel often drops the leading 0 of Egyptian mobiles (1012345678).
  if (/^1[0125]\d{8}$/.test(digits)) return `0${digits}`;
  return digits;
}

async function companyLookups(companyId: string) {
  const [branches, departments, policies] = await Promise.all([
    db.branch.findMany({ where: { companyId, deletedAt: null }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
    db.department.findMany({ where: { companyId }, select: { id: true, name: true, employeeCodeStart: true }, orderBy: { name: "asc" } }),
    db.shiftPolicy.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return { branches, departments, policies };
}

/** The template workbook, with this company's branches, departments and policies as dropdowns. */
export async function buildImportTemplate(companyId: string, locale: "ar" | "en"): Promise<Buffer> {
  const { branches, departments, policies } = await companyLookups(companyId);
  const wb = new ExcelJS.Workbook();
  wb.creator = "TeamLano";
  const ws = wb.addWorksheet(locale === "ar" ? "الموظفين" : "Employees", { views: [{ rightToLeft: locale === "ar", state: "frozen", ySplit: 1 }] });
  ws.columns = IMPORT_COLUMNS.map((c) => ({ header: locale === "ar" ? c.ar : c.en, key: c.key, width: c.width }));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
  header.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  header.height = 28;

  const lists = wb.addWorksheet(locale === "ar" ? "القوائم" : "Lists", { views: [{ rightToLeft: locale === "ar" }] });
  const fill = (col: number, title: string, values: string[]) => {
    lists.getCell(1, col).value = title;
    lists.getCell(1, col).font = { bold: true };
    values.forEach((v, i) => { lists.getCell(i + 2, col).value = v; });
    lists.getColumn(col).width = 28;
    return values.length;
  };
  const types = EMPLOYMENT_TYPES.map((t) => (locale === "ar" ? EMPLOYMENT_AR[t] : t));
  const nB = fill(1, locale === "ar" ? "الفروع" : "Branches", branches.map((b) => b.name));
  const nD = fill(2, locale === "ar" ? "الأقسام" : "Departments", departments.map((d) => d.name));
  const nT = fill(3, locale === "ar" ? "نوع التعيين" : "Employment type", types);
  const nP = fill(4, locale === "ar" ? "سياسات الورديات" : "Shift policies", policies.map((p) => p.name));
  const listName = `'${lists.name}'`;
  const dropdown = (key: ColumnKey, col: string, n: number) => {
    if (n === 0) return;
    const idx = IMPORT_COLUMNS.findIndex((c) => c.key === key) + 1;
    for (let r = 2; r <= IMPORT_MAX_ROWS + 1; r++) {
      ws.getCell(r, idx).dataValidation = { type: "list", allowBlank: true, formulae: [`${listName}!$${col}$2:$${col}$${n + 1}`] };
    }
  };
  dropdown("branch", "A", nB);
  dropdown("department", "B", nD);
  dropdown("employmentType", "C", nT);
  dropdown("shiftPolicy", "D", nP);
  // Codes and phones as text, so Excel keeps leading zeros.
  for (const key of ["employeeCode", "phone", "bankAccount"] as const) {
    ws.getColumn(IMPORT_COLUMNS.findIndex((c) => c.key === key) + 1).numFmt = "@";
  }
  ws.getColumn(IMPORT_COLUMNS.findIndex((c) => c.key === "startDate") + 1).numFmt = "yyyy-mm-dd";

  const help = wb.addWorksheet(locale === "ar" ? "إرشادات" : "Help", { views: [{ rightToLeft: locale === "ar" }] });
  help.getColumn(1).width = 110;
  const lines = locale === "ar"
    ? [
        "إزاي تملا الملف",
        "• كل سطر موظف واحد. الأعمدة اللي عليها * لازم تتملا.",
        "• الفرع والقسم ونوع التعيين وسياسة الوردية: اختار من القايمة اللي بتنزل في الخانة.",
        "• كود الموظف: لو القسم ليه ترقيم تلقائي، سيبه فاضي وهيتعمل لوحده. غير كده لازم تكتبه ومايتكررش.",
        "• تاريخ التعيين بالشكل 2026-01-31 أو 31/01/2026. لو فاضي يبقى النهارده.",
        "• المرتب الشهري والبنك ورقم الحساب اختياريين. لو كتبت المرتب، ملف الرواتب بيتعمل لوحده.",
        "• الموبايل هو اللي الموظف هيدخل بيه التطبيق، فلازم يكون رقمه هو ومايتكررش.",
        "• بعد الرفع هتشوف كل الأسطر قبل الحفظ، وأي غلط هيظهر جنب السطر بتاعه. مفيش حاجة بتتحفظ غير لما الملف كله يبقى سليم.",
      ]
    : [
        "How to fill the file",
        "• One employee per row. Columns marked * are required.",
        "• Branch, department, employment type and shift policy: pick from the cell's dropdown.",
        "• Employee code: leave empty when the department numbers codes automatically; otherwise type a unique code.",
        "• Start date as 2026-01-31 or 31/01/2026. Empty means today.",
        "• Monthly salary, bank and account number are optional. A salary opens the payroll profile.",
        "• The mobile number is how the employee signs in to the app, so it must be their own and not repeated.",
        "• After uploading you review every row before saving; errors show next to their row. Nothing is saved until the whole file is valid.",
      ];
  lines.forEach((l, i) => { const c = help.getCell(i + 1, 1); c.value = l; if (i === 0) c.font = { bold: true, size: 13 }; });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Reads the first sheet and maps header names (Arabic or English) to columns. */
async function readRows(data: Uint8Array): Promise<{ ok: true; rows: Array<{ row: number; values: Record<ColumnKey, string> }> } | { ok: false; code: FileErrorCode }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(Buffer.from(data) as unknown as ArrayBuffer);
  } catch {
    return { ok: false, code: "FILE_UNREADABLE" };
  }
  const ws = wb.worksheets[0];
  if (!ws) return { ok: false, code: "FILE_UNREADABLE" };
  const headerRow = ws.getRow(1);
  const colOf = new Map<ColumnKey, number>();
  headerRow.eachCell((cell, col) => {
    const text = norm(cellText(cell).replace(/\*/g, ""));
    const match = IMPORT_COLUMNS.find((c) => norm(c.ar.replace("*", "")) === text || norm(c.en.replace("*", "")) === text);
    if (match && !colOf.has(match.key)) colOf.set(match.key, col);
  });
  if (!colOf.has("fullName") || !colOf.has("branch")) return { ok: false, code: "HEADERS_NOT_FOUND" };
  const rows: Array<{ row: number; values: Record<ColumnKey, string> }> = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const values = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, colOf.has(c.key) ? cellText(row.getCell(colOf.get(c.key)!)) : ""])) as Record<ColumnKey, string>;
    if (Object.values(values).every((v) => v === "")) continue;
    rows.push({ row: r, values });
    if (rows.length > IMPORT_MAX_ROWS) return { ok: false, code: "TOO_MANY_ROWS" };
  }
  if (rows.length === 0) return { ok: false, code: "NO_ROWS" };
  return { ok: true, rows };
}

/**
 * Checks every row. `canCreate` says whether the importer may add employees
 * to that branch/department (their permission scope).
 */
export async function previewEmployeeImport(
  companyId: string,
  data: Uint8Array,
  canCreate: (branchId: string, departmentId: string | null) => Promise<boolean>,
  /** May open payroll profiles. */
  canPay = false,
): Promise<ImportPreview> {
  const empty = { rows: [], validCount: 0, errorCount: 0, seatsLeft: null };
  if (data.byteLength > IMPORT_MAX_BYTES) return { ok: false, fileError: "FILE_TOO_LARGE", ...empty };
  const read = await readRows(data);
  if (!read.ok) return { ok: false, fileError: read.code, ...empty };
  const { branches, departments, policies } = await companyLookups(companyId);
  const byName = <T extends { name: string }>(list: T[], extra?: (x: T) => string | null) => {
    const map = new Map<string, T>();
    for (const item of list) {
      map.set(norm(item.name), item);
      const alt = extra?.(item);
      if (alt) map.set(norm(alt), item);
    }
    return map;
  };
  const branchMap = byName(branches, (b) => b.code);
  const deptMap = byName(departments);
  const policyMap = byName(policies);
  const typeMap = new Map<string, EmploymentType>();
  for (const t of EMPLOYMENT_TYPES) { typeMap.set(norm(t), t); typeMap.set(norm(EMPLOYMENT_AR[t]), t); typeMap.set(norm(t.replace("_", " ")), t); }

  const typedCodes = read.rows.map((r) => r.values.employeeCode).filter(Boolean);
  const taken = new Set((await db.employee.findMany({ where: { companyId, employeeCode: { in: typedCodes } }, select: { employeeCode: true } })).map((e) => e.employeeCode));
  const seen = new Map<string, number>();
  for (const code of typedCodes) seen.set(code, (seen.get(code) ?? 0) + 1);
  const permissionCache = new Map<string, boolean>();

  const rows: ImportRow[] = [];
  for (const { row, values: v } of read.rows) {
    const errors: ImportErrorCode[] = [];
    if (v.fullName.length < 2) errors.push("NAME_REQUIRED");
    const branch = v.branch ? branchMap.get(norm(v.branch)) : undefined;
    if (!v.branch) errors.push("BRANCH_REQUIRED");
    else if (!branch) errors.push("BRANCH_NOT_FOUND");
    const dept = v.department ? deptMap.get(norm(v.department)) : undefined;
    if (v.department && !dept) errors.push("DEPARTMENT_NOT_FOUND");
    const policy = v.shiftPolicy ? policyMap.get(norm(v.shiftPolicy)) : undefined;
    if (v.shiftPolicy && !policy) errors.push("SHIFT_POLICY_NOT_FOUND");
    const type = v.employmentType ? typeMap.get(norm(v.employmentType)) : "FULL_TIME";
    if (!type) errors.push("EMPLOYMENT_TYPE_INVALID");
    const email = v.email.toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("EMAIL_INVALID");
    const phone = normalizePhone(v.phone);
    if (phone === "invalid") errors.push("PHONE_INVALID");
    const start = parseDate(v.startDate);
    if (start === "invalid") errors.push("DATE_INVALID");
    const salaryText = latinDigits(v.salary).replace(/[,٬\s]/g, "");
    const salary = salaryText ? Number(salaryText) : null;
    if (salary !== null && !(Number.isInteger(salary) && salary > 0 && salary <= 10_000_000)) errors.push("SALARY_INVALID");
    if (salary === null && (v.bankName || v.bankAccount)) errors.push("SALARY_REQUIRED");
    if (salary !== null && !canPay) errors.push("NO_PAYROLL_PERMISSION");
    const code = latinDigits(v.employeeCode).trim();
    const autoCode = !code && !!dept && dept.employeeCodeStart !== null;
    if (!code && !autoCode) errors.push("CODE_REQUIRED");
    if (code && taken.has(code)) errors.push("CODE_TAKEN");
    if (code && (seen.get(v.employeeCode) ?? 0) > 1) errors.push("CODE_DUPLICATE_IN_FILE");
    if (branch) {
      const key = `${branch.id}|${dept?.id ?? ""}`;
      if (!permissionCache.has(key)) permissionCache.set(key, await canCreate(branch.id, dept?.id ?? null));
      if (!permissionCache.get(key)) errors.push("NO_PERMISSION_FOR_BRANCH");
    }
    rows.push({
      row,
      fullName: v.fullName,
      arabicName: v.arabicName || null,
      employeeCode: code || null,
      branchId: branch?.id ?? null,
      branchName: branch?.name ?? v.branch,
      departmentId: dept?.id ?? null,
      departmentName: dept?.name ?? (v.department || null),
      autoCode,
      jobTitle: v.jobTitle || null,
      phone: phone === "invalid" ? v.phone : phone,
      email: email || null,
      employmentType: type ?? "FULL_TIME",
      shiftPolicyId: policy?.id ?? null,
      startDate: start === "invalid" ? v.startDate : start,
      salary: Number.isFinite(salary) ? salary : null,
      bankName: v.bankName || null,
      bankAccount: latinDigits(v.bankAccount) || null,
      errors,
    });
  }

  const seatsLeft = await seatsRemaining(companyId);
  const errorCount = rows.filter((r) => r.errors.length > 0).length;
  const validCount = rows.length - errorCount;
  if (seatsLeft !== null && rows.length > seatsLeft) return { ok: false, fileError: "SEAT_LIMIT", rows, validCount, errorCount, seatsLeft };
  return { ok: errorCount === 0, rows, validCount, errorCount, seatsLeft };
}

class SeatLimitError extends Error {}

async function seatsRemaining(companyId: string, client: Prisma.TransactionClient = db): Promise<number | null> {
  const tenant = await client.tenant.findUnique({ where: { id: companyId }, include: { subscription: { include: { plan: true } } } });
  if (!tenant?.subscription?.plan) return null;
  const cap = employeeCap(tenant.subscription, tenant.subscription.plan);
  const count = await client.employee.count({ where: { companyId, deletedAt: null, status: { not: "LEFT" } } });
  return Math.max(0, cap - count);
}

/** Saves a fully valid preview in one transaction. Returns created employee ids. */
export async function commitEmployeeImport(companyId: string, rows: ImportRow[]): Promise<{ ok: true; ids: string[] } | { ok: false; code: "CODE_TAKEN" | "CODE_RANGE_FULL" | "INVALID" | "SEAT_LIMIT" }> {
  if (rows.some((r) => r.errors.length > 0 || !r.branchId)) return { ok: false, code: "INVALID" };
  // An empty start date means today in the company's time zone.
  const [settings, insuranceEnrolled] = await Promise.all([db.companySettings.findUnique({ where: { companyId }, select: { timezone: true } }), enrollsNewEmployees(companyId)]);
  const today = tenantToday(settings?.timezone ?? "Africa/Cairo").ymd;
  try {
    const ids = await db.$transaction(async (tx) => {
      // One import at a time per company, so two together cannot pass the seats paid for.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`employee-import:${companyId}`}))`;
      const seats = await seatsRemaining(companyId, tx);
      if (seats !== null && rows.length > seats) throw new SeatLimitError();
      const created: string[] = [];
      for (const r of rows) {
        let code = r.employeeCode;
        if (r.autoCode && r.departmentId) {
          const next = await allocateEmployeeCode(tx, companyId, r.departmentId);
          if (!next) throw new EmployeeCodeRangeFullError();
          code = next.code;
        }
        const emp = await tx.employee.create({
          data: {
            companyId,
            employeeCode: code!,
            fullName: r.fullName,
            arabicName: r.arabicName,
            phone: r.phone,
            email: r.email,
            jobTitle: r.jobTitle,
            branchId: r.branchId!,
            departmentId: r.departmentId,
            employmentType: r.employmentType,
            defaultShiftPolicyId: r.shiftPolicyId,
            status: "ACTIVE",
            startDate: new Date(`${r.startDate ?? today}T00:00:00Z`),
            startDateConfirmed: Boolean(r.startDate),
          },
          select: { id: true },
        });
        created.push(emp.id);
      }
      const paid = rows.flatMap((r, i) => (r.salary === null ? [] : [{ companyId, employeeId: created[i], baseSalary: r.salary, salaryType: "MONTHLY" as const, bankName: r.bankName, bankAccount: r.bankAccount, insuranceEnrolled }]));
      if (paid.length) await tx.payrollProfile.createMany({ data: paid });
      return created;
    }, { timeout: 200_000, maxWait: 10_000 });
    return { ok: true, ids };
  } catch (e) {
    if (e instanceof SeatLimitError) return { ok: false, code: "SEAT_LIMIT" };
    if (e instanceof EmployeeCodeRangeFullError) return { ok: false, code: "CODE_RANGE_FULL" };
    if ((e as { code?: string })?.code === "P2002") return { ok: false, code: "CODE_TAKEN" };
    throw e;
  }
}
