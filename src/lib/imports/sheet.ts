/** Reading uploaded tables (Excel, CSV, or a device's text log) into plain text rows. */
import ExcelJS from "exceljs";

export const IMPORT_FILE_MAX_BYTES = 4 * 1024 * 1024;
export const IMPORT_MAX_LINES = 40_000;

export type SheetError = "FILE_UNREADABLE" | "FILE_TOO_LARGE" | "FILE_OLD_EXCEL" | "NO_ROWS" | "TOO_MANY_ROWS" | "HEADERS_NOT_FOUND";
/** One line of the file with its number as Excel shows it. */
export type SheetRow = { row: number; cells: string[] };

export const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** Header and name matching: case, Arabic letter variants, marks and punctuation do not matter. */
export const norm = (value: string) =>
  value.normalize("NFKC").replace(/[\u064B-\u0652*:]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[\s._-]+/g, " ").trim().toLowerCase();

/** Excel keeps times as fractions of a day and dates without a zone; both become plain text here. */
function dateText(value: Date): string {
  const iso = new Date(Math.round(value.getTime() / 1000) * 1000).toISOString();
  if (value.getUTCFullYear() < 1901) return iso.slice(11, 19);
  return iso.slice(11, 19) === "00:00:00" ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return dateText(value);
  if (typeof value === "object") {
    if ("richText" in value) return value.richText.map((r) => r.text).join("").trim();
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("text" in value) return String(value.text).trim();
    return "";
  }
  return String(value).trim();
}

function decode(data: Uint8Array): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("windows-1256").decode(data); // Arabic Windows software
  }
}

function splitLine(line: string, separator: string): string[] {
  if (separator === "\t") return line.split("\t").map((c) => c.trim());
  const cells: string[] = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (quoted && line[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (c === separator && !quoted) { cells.push(cell.trim()); cell = ""; }
    else cell += c;
  }
  return [...cells, cell.trim()];
}

export async function readSheet(data: Uint8Array): Promise<{ ok: true; rows: SheetRow[] } | { ok: false; code: SheetError }> {
  if (data.byteLength > IMPORT_FILE_MAX_BYTES) return { ok: false, code: "FILE_TOO_LARGE" };
  if (data[0] === 0xd0 && data[1] === 0xcf) return { ok: false, code: "FILE_OLD_EXCEL" };
  const rows: SheetRow[] = [];
  if (data[0] === 0x50 && data[1] === 0x4b) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(Buffer.from(data) as unknown as ArrayBuffer);
    } catch {
      return { ok: false, code: "FILE_UNREADABLE" };
    }
    const ws = wb.worksheets[0];
    if (!ws) return { ok: false, code: "FILE_UNREADABLE" };
    if (ws.actualRowCount > IMPORT_MAX_LINES) return { ok: false, code: "TOO_MANY_ROWS" };
    ws.eachRow((row, number) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, col) => { cells[col - 1] = cellText(cell.value); });
      if (cells.some(Boolean)) rows.push({ row: number, cells: Array.from(cells, (c) => c ?? "") });
    });
  } else {
    const text = decode(data).replace(/^\uFEFF/, "");
    if (text.includes("\u0000")) return { ok: false, code: "FILE_UNREADABLE" };
    const lines = text.split(/\r\n|\r|\n/);
    if (lines.length > IMPORT_MAX_LINES) return { ok: false, code: "TOO_MANY_ROWS" };
    const sample = lines.find((l) => l.trim()) ?? "";
    const separator = sample.includes("\t") ? "\t" : (sample.match(/;/g)?.length ?? 0) > (sample.match(/,/g)?.length ?? 0) ? ";" : ",";
    lines.forEach((line, i) => { if (line.trim()) rows.push({ row: i + 1, cells: splitLine(line, separator) }); });
  }
  return rows.length ? { ok: true, rows } : { ok: false, code: "NO_ROWS" };
}

/** Finds the header line (first 10 lines) and which column each wanted field is in. */
export function findColumns<K extends string>(rows: SheetRow[], names: Record<K, string[]>, required: (found: Set<K>) => boolean): { index: number; col: Partial<Record<K, number>> } | null {
  const wanted = Object.entries(names).map(([key, list]) => [key as K, (list as string[]).map(norm)] as const);
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const col: Partial<Record<K, number>> = {};
    const titles = rows[i].cells.map(norm);
    // The earlier names in a list win: "AC-No." is the person, "No." only a line number.
    for (const [key, list] of wanted) {
      const title = list.find((name) => titles.includes(name));
      if (title) col[key] = titles.indexOf(title);
    }
    if (required(new Set(Object.keys(col) as K[]))) return { index: i, col };
  }
  return null;
}

/** Whether slash dates in the file are month first (some device software writes US dates). */
export function monthFirst(values: string[]): boolean {
  let first = false;
  for (const value of values) {
    const m = latinDigits(value).match(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/);
    if (!m) continue;
    if (+m[1] > 12) return false;
    if (+m[2] > 12) first = true;
  }
  return first;
}

export function parseDay(raw: string, usOrder = false): string | null {
  const s = latinDigits(raw).trim();
  let y: number, mo: number, d: number;
  let m = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/);
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else {
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (!m) return null;
    [y, mo, d] = usOrder ? [+m[3], +m[1], +m[2]] : [+m[3], +m[2], +m[1]];
  }
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d || y < 2015 || y > 2100) return null;
  return date.toISOString().slice(0, 10);
}

/** "8:05", "08:05:11", "5:30 PM", "5:30 م" to "HH:MM"; null when there is no time in it. */
export function parseTime(raw: string): string | null {
  const m = latinDigits(raw).match(/(?:^|[\sT])(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*(am|pm|a|p|ص|م)?\.?\s*$/i);
  if (!m) return null;
  let h = +m[1];
  const half = m[3]?.toLowerCase();
  if (half && (h < 1 || h > 12)) return null;
  if (half === "pm" || half === "p" || half === "م") h = (h % 12) + 12;
  else if (half) h = h % 12;
  if (h > 23 || +m[2] > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

export async function workbook(input: { name: string; rtl: boolean; headers: Array<{ title: string; width: number; format?: string }>; rows?: string[][]; help: string[]; helpName: string }): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "TeamLano";
  const ws = wb.addWorksheet(input.name, { views: [{ rightToLeft: input.rtl, state: "frozen", ySplit: 1 }] });
  ws.columns = input.headers.map((h) => ({ header: h.title, width: h.width, style: h.format ? { numFmt: h.format } : {} }));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
  header.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  header.height = 28;
  input.rows?.forEach((row) => ws.addRow(row));
  const help = wb.addWorksheet(input.helpName, { views: [{ rightToLeft: input.rtl }] });
  help.getColumn(1).width = 110;
  input.help.forEach((line, i) => { help.getCell(i + 1, 1).value = line; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Finds employees by code as typed, else ignoring leading zeros when that is unambiguous (devices drop them). */
export function codeIndex<T extends { employeeCode: string }>(employees: T[]): (code: string) => T | undefined {
  const exact = new Map(employees.map((e) => [e.employeeCode.trim().toLowerCase(), e]));
  const bare = (code: string) => code.replace(/^0+(?=.)/, "");
  const loose = new Map<string, T | null>();
  for (const e of employees) {
    const key = bare(e.employeeCode.trim().toLowerCase());
    loose.set(key, loose.has(key) ? null : e);
  }
  return (code) => {
    const key = latinDigits(code).trim().toLowerCase();
    return exact.get(key) ?? loose.get(bare(key)) ?? undefined;
  };
}
