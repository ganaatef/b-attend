import { describe, expect, it } from "vitest";
import { pairPunches } from "@/lib/imports/attendance";
import { splitInstalments } from "@/lib/imports/opening-balances";
import { codeIndex, findColumns, monthFirst, parseDay, parseTime, readSheet } from "@/lib/imports/sheet";
import { invitationEmail } from "@/lib/email/templates";
import { parseSender } from "@/lib/email/transactional";
import { NEW_COMPANY_STATUTORY_CONFIG, withLawFigures } from "@/lib/hr/statutory-config";
import { DEFAULT_RULES, payrollMonthStart, resolveRule } from "@/lib/hr/payroll-rules";

const at = (text: string) => new Date(`2026-11-${text}:00Z`);

describe("fingerprint punches to shifts", () => {
  it("pairs in and out, ignores double touches, and closes a night shift the next morning", () => {
    expect(pairPunches([at("01T08:00"), at("01T08:02"), at("01T17:00"), at("02T22:00"), at("03T06:00")], 960)).toEqual([
      { in: at("01T08:00"), out: at("01T17:00") },
      { in: at("02T22:00"), out: at("03T06:00") },
    ]);
  });
  it("one forgotten clock-out does not shift the days after it", () => {
    expect(pairPunches([at("01T08:00"), at("02T08:00"), at("02T17:00")], 960)).toEqual([
      { in: at("01T08:00"), out: null },
      { in: at("02T08:00"), out: at("02T17:00") },
    ]);
  });
  it("continues a shift left open by an earlier file", () => {
    expect(pairPunches([at("01T17:00")], 960, at("01T08:00"))).toEqual([{ in: at("01T08:00"), out: at("01T17:00") }]);
  });
});

describe("reading files", () => {
  it("reads times and dates the ways people and devices write them", () => {
    expect(["8:05", "17:30:11", "5:30 PM", "٥:٣٠ م", "12:10 AM", "2026-11-01 08:01:12"].map(parseTime)).toEqual(["08:05", "17:30", "17:30", "17:30", "00:10", "08:01"]);
    expect([parseTime("25:00"), parseTime("absent"), parseTime("2026-11-01")]).toEqual([null, null, null]);
    expect(parseDay("5/11/2026")).toBe("2026-11-05");
    expect(parseDay("11/5/2026", true)).toBe("2026-11-05");
    expect(parseDay("31/02/2026")).toBeNull();
    expect(monthFirst(["11/5/2026 08:00", "11/25/2026 08:00"])).toBe(true);
    expect(monthFirst(["5/11/2026", "25/11/2026"])).toBe(false);
  });
  it("takes the device's person number, not its line number", async () => {
    const sheet = await readSheet(new TextEncoder().encode("No.,AC-No.,Name,Time,State\n1,0007,Mona,11/25/2026 8:01 AM,C/In\n"));
    if (!sheet.ok) throw new Error(sheet.code);
    expect(findColumns(sheet.rows, { code: ["ac no", "no"], at: ["time"] }, (f) => f.size === 2)?.col).toEqual({ code: 1, at: 3 });
  });
  it("says so for an old Excel file", async () => {
    expect(await readSheet(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toEqual({ ok: false, code: "FILE_OLD_EXCEL" });
  });
  it("matches codes without leading zeros only when that is one person", () => {
    const find = codeIndex([{ employeeCode: "007" }, { employeeCode: "010" }, { employeeCode: "10" }, { employeeCode: "0012" }, { employeeCode: "012" }]);
    expect(find("7")?.employeeCode).toBe("007");
    expect(find("10")?.employeeCode).toBe("10");
    expect(find("12")).toBeUndefined();
  });
});

describe("small rules", () => {
  it("instalments add up to the amount", () => {
    expect(splitInstalments(1000, 3)).toEqual([334, 333, 333]);
  });
  it("emails never carry a name's HTML", () => {
    const mail = invitationEmail({ to: "a@b.co", name: '<img src=x onerror="x">', company: "A & B", role: { ar: "محاسب", en: "Accountant" }, url: "https://x.co/i?a=1&b=2", hours: 72 });
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("A &amp; B");
    expect(mail.text).toContain("https://x.co/i?a=1&b=2");
    expect(parseSender("B-Attend <no-reply@x.co>")).toEqual({ name: "B-Attend", email: "no-reply@x.co" });
    expect(parseSender("a@x.co")).toEqual({ name: "B-Attend", email: "a@x.co" });
  });
  it("a new company's insurance follows the law month by month until HR types its own", () => {
    const figures = (y: number, m: number, followLaw = true) =>
      withLawFigures({ ...NEW_COMPANY_STATUTORY_CONFIG, insurance: { ...NEW_COMPANY_STATUTORY_CONFIG.insurance, followLaw } }, resolveRule(DEFAULT_RULES, "social_insurance", payrollMonthStart(y, m))?.value).insurance;
    expect(figures(2026, 12)).toMatchObject({ enabled: true, maxWage: 16700, employeeRate: 0.11 });
    expect(figures(2027, 1)).toMatchObject({ maxWage: 19300, employeeRate: 0.115 });
    expect(figures(2027, 1, false).maxWage).toBe(NEW_COMPANY_STATUTORY_CONFIG.insurance.maxWage);
  });
});
