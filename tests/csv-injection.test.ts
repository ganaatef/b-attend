import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";

describe("toCsv formula injection", () => {
  const columns = [{ key: "name", label: "Name" }, { key: "n", label: "N" }];
  it("neutralizes formula-looking text", () => {
    const csv = toCsv([{ name: "=HYPERLINK(\"http://x\")", n: 1 }, { name: "+1", n: 2 }, { name: "@SUM(A1)", n: 3 }, { name: "-2+3", n: 4 }], columns);
    const lines = csv.split("\r\n");
    expect(lines[1].startsWith("\"'=HYPERLINK")).toBe(true);
    expect(lines[2].startsWith("'+1")).toBe(true);
    expect(lines[3].startsWith("'@SUM")).toBe(true);
    expect(lines[4].startsWith("'-2+3")).toBe(true);
  });
  it("keeps normal text and negative numbers", () => {
    const csv = toCsv([{ name: "Ahmed", n: -5 }], columns);
    expect(csv.split("\r\n")[1]).toBe("Ahmed,-5");
  });
});
