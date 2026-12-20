import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime } from "@/lib/csv";
import { excelFilename } from "@/lib/excel/exporter";
import { dayKeyFromYmd, zonedDateTime } from "@/lib/time/tenant-time";

const CAIRO = "Africa/Cairo";

describe("CSV export times use the tenant zone", () => {
  it("writes a 09:00 Cairo winter punch as 09:00, not 07:00", () => {
    expect(formatTime(zonedDateTime("2026-12-21", "09:00", CAIRO), CAIRO)).toBe("09:00");
  });

  it("writes a 09:00 Cairo summer punch as 09:00, not 06:00", () => {
    expect(formatTime(zonedDateTime("2026-07-15", "09:00", CAIRO), CAIRO)).toBe("09:00");
  });

  it("defaults to Cairo and writes date-times on the Cairo date", () => {
    const t = zonedDateTime("2026-12-22", "00:30", CAIRO);
    expect(formatTime(t)).toBe("00:30");
    expect(formatDateTime(t, CAIRO)).toBe("2026-12-22 00:30");
  });

  it("writes day keys as their calendar date", () => {
    expect(formatDate(dayKeyFromYmd("2026-12-21"))).toBe("2026-12-21");
    // A legacy key written as Cairo local midnight still reads as that date.
    expect(formatDate(new Date("2026-12-20T22:00:00.000Z"))).toBe("2026-12-21");
    expect(formatTime(null)).toBe("");
  });

  it("names Excel files with an explicit date", () => {
    expect(excelFilename("report", "2026-12-21")).toBe("report-2026-12-21.xlsx");
    expect(excelFilename("report")).toMatch(/^report-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });
});
