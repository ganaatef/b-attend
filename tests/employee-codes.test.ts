import { describe, expect, it } from "vitest";
import {
  MAX_EMPLOYEE_NUMBER,
  effectiveRangeEnd,
  findRangeConflict,
  formatEmployeeCode,
  isValidCodePrefix,
  nextEmployeeCode,
  normalizeCodePrefix,
  parseRangeSettings,
  type DepartmentCodeRange,
} from "@/lib/employee-codes";

const dept = (over: Partial<DepartmentCodeRange> & { id: string }): DepartmentCodeRange => ({
  prefix: null,
  start: null,
  end: null,
  next: null,
  ...over,
});

describe("employee code format", () => {
  it("is the plain number without a prefix", () => {
    expect(formatEmployeeCode(null, 500)).toBe("500");
    expect(formatEmployeeCode("", 7)).toBe("7");
  });
  it("is PREFIX-number with a prefix, upper-cased", () => {
    expect(formatEmployeeCode("drv", 500)).toBe("DRV-500");
    expect(formatEmployeeCode(" K ", 1)).toBe("K-1");
  });
  it("normalizes and validates prefixes", () => {
    expect(normalizeCodePrefix("  kit ")).toBe("KIT");
    expect(normalizeCodePrefix("   ")).toBeNull();
    expect(isValidCodePrefix("KIT")).toBe(true);
    expect(isValidCodePrefix("B2")).toBe(true);
    expect(isValidCodePrefix(null)).toBe(true);
    expect(isValidCodePrefix("K-1")).toBe(false);
    expect(isValidCodePrefix("مطبخ")).toBe(false);
    expect(isValidCodePrefix("ABCDEFGHI")).toBe(false);
  });
});

describe("nextEmployeeCode", () => {
  it("returns null when the department has no range", () => {
    const d = dept({ id: "a", prefix: "KIT" });
    expect(nextEmployeeCode(d, [d], [])).toBeNull();
  });

  it("starts at the range start and counts up", () => {
    const d = dept({ id: "a", start: 500 });
    expect(nextEmployeeCode(d, [d], [])).toEqual({ code: "500", number: 500 });
    expect(nextEmployeeCode(d, [d], ["500"])).toEqual({ code: "501", number: 501 });
    expect(nextEmployeeCode(d, [d], ["500", "501", "502"])?.code).toBe("503");
  });

  it("uses the prefix", () => {
    const d = dept({ id: "a", prefix: "K", start: 500 });
    expect(nextEmployeeCode(d, [d], ["500"])?.code).toBe("K-500");
  });

  it("skips codes already used anywhere in the company, case-insensitively", () => {
    const d = dept({ id: "a", prefix: "K", start: 1 });
    expect(nextEmployeeCode(d, [d], ["k-1", " K-2 ", "K-4"])?.code).toBe("K-3");
  });

  it("continues from the cursor and does not re-issue numbers below it", () => {
    const d = dept({ id: "a", start: 500, next: 510 });
    // 500-509 were issued; 503's employee was removed, but we keep going up.
    expect(nextEmployeeCode(d, [d], ["500", "501", "502"])?.code).toBe("510");
  });

  it("ignores a cursor below the start (range moved up)", () => {
    const d = dept({ id: "a", start: 900, next: 510 });
    expect(nextEmployeeCode(d, [d], [])?.code).toBe("900");
  });

  it("stops at an explicit end and then fills gaps below the cursor", () => {
    const d = dept({ id: "a", start: 1, end: 3, next: 4 });
    expect(nextEmployeeCode(d, [d], ["1", "3"])?.code).toBe("2");
    expect(nextEmployeeCode(d, [d], ["1", "2", "3"])).toBeNull();
  });

  it("ends a range implicitly before the next department with the same prefix", () => {
    const kitchen = dept({ id: "k", start: 100 });
    const service = dept({ id: "s", start: 200 });
    const drivers = dept({ id: "d", prefix: "DRV", start: 150 });
    const all = [kitchen, service, drivers];
    expect(effectiveRangeEnd(kitchen, all)).toBe(199);
    expect(effectiveRangeEnd(service, all)).toBe(MAX_EMPLOYEE_NUMBER);
    expect(effectiveRangeEnd(drivers, all)).toBe(MAX_EMPLOYEE_NUMBER);
    const used = Array.from({ length: 100 }, (_, i) => String(100 + i));
    expect(nextEmployeeCode(kitchen, all, used)).toBeNull();
    expect(nextEmployeeCode(service, all, used)?.code).toBe("200");
  });

  it("never returns a used code, whatever the inputs", () => {
    const d = dept({ id: "a", start: 10, end: 30, next: 20 });
    const used = new Set<string>();
    for (let i = 0; i < 21; i++) {
      const r = nextEmployeeCode(d, [d], used);
      expect(r).not.toBeNull();
      expect(used.has(r!.code)).toBe(false);
      used.add(r!.code);
    }
    expect(nextEmployeeCode(d, [d], used)).toBeNull();
  });
});

describe("parseRangeSettings", () => {
  it("accepts empty settings (no range)", () => {
    expect(parseRangeSettings({ code: "", start: "", end: "" })).toEqual({ ok: true, value: { prefix: null, start: null, end: null } });
  });
  it("parses prefix, start and end", () => {
    expect(parseRangeSettings({ code: "kit", start: "500", end: "599" })).toEqual({ ok: true, value: { prefix: "KIT", start: 500, end: 599 } });
  });
  it("rejects bad input", () => {
    expect(parseRangeSettings({ code: "K-1" })).toEqual({ ok: false, error: "INVALID_PREFIX" });
    expect(parseRangeSettings({ start: "abc" })).toEqual({ ok: false, error: "INVALID_START" });
    expect(parseRangeSettings({ start: "0" })).toEqual({ ok: false, error: "INVALID_START" });
    expect(parseRangeSettings({ start: "1.5" })).toEqual({ ok: false, error: "INVALID_START" });
    expect(parseRangeSettings({ start: String(MAX_EMPLOYEE_NUMBER + 1) })).toEqual({ ok: false, error: "INVALID_START" });
    expect(parseRangeSettings({ start: "10", end: "x" })).toEqual({ ok: false, error: "INVALID_END" });
    expect(parseRangeSettings({ end: "10" })).toEqual({ ok: false, error: "END_WITHOUT_START" });
    expect(parseRangeSettings({ start: "10", end: "9" })).toEqual({ ok: false, error: "END_BEFORE_START" });
  });
});

describe("findRangeConflict", () => {
  const kitchen = dept({ id: "k", start: 100, end: 199 });
  it("allows separate ranges and open-ended ranges that start apart", () => {
    expect(findRangeConflict(dept({ id: "s", start: 200 }), [kitchen])).toBeNull();
    expect(findRangeConflict(dept({ id: "s", start: 300 }), [dept({ id: "k", start: 100 })])).toBeNull();
  });
  it("allows the same numbers under a different prefix", () => {
    expect(findRangeConflict(dept({ id: "d", prefix: "DRV", start: 100, end: 199 }), [kitchen])?.id).toBeUndefined();
  });
  it("flags the same start and overlapping explicit ranges", () => {
    expect(findRangeConflict(dept({ id: "s", start: 100 }), [dept({ id: "k", start: 100 })])?.id).toBe("k");
    expect(findRangeConflict(dept({ id: "s", start: 150, end: 250 }), [kitchen])?.id).toBe("k");
    expect(findRangeConflict(dept({ id: "s", start: 50 }), [kitchen])).toBeNull();
    expect(findRangeConflict(dept({ id: "s", start: 50, end: 120 }), [kitchen])?.id).toBe("k");
  });
  it("flags a start inside numbers another department already issued", () => {
    const issued = dept({ id: "k", start: 100, next: 161 });
    expect(findRangeConflict(dept({ id: "s", start: 150 }), [issued])?.id).toBe("k");
    expect(findRangeConflict(dept({ id: "s", start: 161 }), [issued])).toBeNull();
  });
  it("ignores the department itself and departments without a range", () => {
    expect(findRangeConflict(dept({ id: "k", start: 100, end: 150 }), [kitchen, dept({ id: "x" })])).toBeNull();
    expect(findRangeConflict(dept({ id: "s" }), [kitchen])).toBeNull();
  });
});
