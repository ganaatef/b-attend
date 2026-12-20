/**
 * B-Attend CSV export utility — UTF-8 BOM + proper escaping.
 * Times are written on the tenant's wall clock, never in the server zone.
 */

import { DEFAULT_TENANT_TIME_ZONE, tenantHm, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

export interface CsvColumn {
  key: string;
  label: string;
}

export interface CsvRow {
  [key: string]: string | number | null | undefined;
}

/**
 * Spreadsheet apps run a cell as a formula when text starts with = + - @ or a
 * tab/CR. Names and free text in exports come from users, so such text gets a
 * leading apostrophe. Real numbers are left alone.
 */
export function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function toCsv(rows: CsvRow[], columns: CsvColumn[]): string {
  const escape = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return "";
    const s = typeof val === "number" ? String(val) : neutralizeFormula(String(val));
    if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const header = columns.map((c) => escape(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => escape(r[c.key])).join(",")).join("\r\n");
  // UTF-8 BOM so Arabic and special chars render in Excel
  return "\uFEFF" + header + "\r\n" + body;
}

export function csvFilename(prefix: string, filters: Record<string, string | undefined>): string {
  const parts = [prefix];
  if (filters.from) parts.push(filters.from);
  if (filters.to) parts.push(filters.to);
  if (filters.branch) parts.push("branch");
  return `${parts.join("-")}.csv`;
}

/** A day key (UTC midnight of a tenant date) as "YYYY-MM-DD". */
export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return "";
  return ymdFromDayKey(dt);
}

/** An instant as 24-hour "HH:mm" on the tenant's wall clock. */
export function formatTime(d: Date | string | null | undefined, timeZone: string = DEFAULT_TENANT_TIME_ZONE): string {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return "";
  return tenantHm(dt, timeZone);
}

/** An instant as "YYYY-MM-DD HH:mm" on the tenant's wall clock. */
export function formatDateTime(d: Date | string | null | undefined, timeZone: string = DEFAULT_TENANT_TIME_ZONE): string {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return "";
  return `${tenantYmd(dt, timeZone)} ${tenantHm(dt, timeZone)}`;
}
