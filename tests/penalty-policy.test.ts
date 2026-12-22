import { describe, expect, it } from "vitest";
import { MAX_PENALTY_DAYS, SUGGESTED_POLICY, parsePenaltyCell, parsePolicyWorkbook, policyWorkbook, stepFor, validatePolicyItem } from "@/lib/hr/penalty-policy";
import ExcelJS from "exceljs";

describe("penalty policy", () => {
  it("the suggested policy stays inside the legal limit and never gets lighter", () => {
    for (const item of SUGGESTED_POLICY) {
      expect(validatePolicyItem(item)).toBeNull();
      expect(Math.max(...item.steps)).toBeLessThanOrEqual(MAX_PENALTY_DAYS);
      expect([...item.steps].sort((a, b) => a - b)).toEqual(item.steps);
    }
    expect(new Set(SUGGESTED_POLICY.map((i) => i.title)).size).toBe(SUGGESTED_POLICY.length);
  });
  it("reads what people type", () => {
    expect(["إنذار كتابي", "ربع يوم", "نصف يوم", "نص يوم", "يوم", "يومين", "٣ أيام", "0.5", 4, "", "كلام"].map(parsePenaltyCell)).toEqual([0, 0.25, 0.5, 0.5, 1, 2, 3, 0.5, 4, "empty", null]);
  });
  it("repeats the last step", () => {
    expect([1, 2, 3, 9].map((n) => stepFor([0, 0.5, 1], n))).toEqual([0, 0.5, 1, 1]);
  });
  it("survives an Excel round trip, and reports bad rows", async () => {
    const file = await policyWorkbook(SUGGESTED_POLICY);
    const back = await parsePolicyWorkbook(new Uint8Array(file).buffer);
    expect(back).toEqual({ items: SUGGESTED_POLICY, errors: [] });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(new Uint8Array(file).buffer);
    wb.worksheets[0].getCell(2, 3).value = "7 أيام";
    wb.worksheets[0].getCell(3, 2).value = "";
    wb.worksheets[0].getCell(4, 4).value = "???";
    const bad = await parsePolicyWorkbook(await wb.xlsx.writeBuffer() as ArrayBuffer);
    expect(bad!.errors).toEqual([{ row: 2, code: "STEP_TOO_HIGH" }, { row: 3, code: "TITLE_MISSING" }, { row: 4, code: "STEP_UNREADABLE" }]);
    expect(await parsePolicyWorkbook(new TextEncoder().encode("not excel").buffer as ArrayBuffer)).toBeNull();
  });
});
