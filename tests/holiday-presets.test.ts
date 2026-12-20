import { describe, expect, it } from "vitest";

import { egyptFixedHolidays, egyptHolidays2027, orthodoxEasterYmd, shamElNessimYmd } from "@/lib/attendance/holiday-presets";

describe("Egypt official holidays 2027", () => {
  it("has the seven fixed-date holidays, none of them estimates", () => {
    const fixed = egyptFixedHolidays(2027);
    expect(fixed.map((h) => h.ymd)).toEqual([
      "2027-01-07",
      "2027-01-25",
      "2027-04-25",
      "2027-05-01",
      "2027-06-30",
      "2027-07-23",
      "2027-10-06",
    ]);
    expect(fixed.every((h) => !h.estimated && h.nameAr.length > 0)).toBe(true);
  });

  it("calculates Coptic Easter and Sham El Nessim", () => {
    expect(orthodoxEasterYmd(2025)).toBe("2025-04-20");
    expect(orthodoxEasterYmd(2026)).toBe("2026-04-12");
    expect(orthodoxEasterYmd(2027)).toBe("2027-05-02");
    expect(shamElNessimYmd(2027)).toBe("2027-05-03");
  });

  it("marks every Islamic (lunar) holiday as an estimate and keeps dates unique and sorted", () => {
    const all = egyptHolidays2027();
    const lunar = all.filter((h) => /Eid|Arafat|Islamic|Prophet/.test(h.name));
    expect(lunar.length).toBeGreaterThanOrEqual(6);
    expect(lunar.every((h) => h.estimated)).toBe(true);
    const ymds = all.map((h) => h.ymd);
    expect(new Set(ymds).size).toBe(ymds.length);
    expect([...ymds].sort()).toEqual(ymds);
    expect(ymds.every((ymd) => ymd.startsWith("2027-"))).toBe(true);
  });
});
