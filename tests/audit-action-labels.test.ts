import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

import { auditActionLabelsAr, displayAuditAction } from "@/lib/locale-display";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** Every audit action written with a literal code, e.g. `action: "BRANCH_CREATED"`. */
function auditActionsInSource(): string[] {
  const actions = new Set<string>();
  for (const file of sourceFiles(join(__dirname, "..", "src"))) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/action: (?:[^"\n]*\? )?"([A-Z][A-Z_]+)"(?: : "([A-Z][A-Z_]+)")?/g)) {
      actions.add(match[1]);
      if (match[2]) actions.add(match[2]);
    }
  }
  return [...actions].sort();
}

describe("audit action labels", () => {
  it("has an Arabic label for every audit action the app records", () => {
    const missing = auditActionsInSource().filter((action) => !auditActionLabelsAr[action]);
    expect(missing).toEqual([]);
  });

  it("reads unknown actions as a sentence in English", () => {
    expect(displayAuditAction("SOMETHING_NEW_HAPPENED", "en")).toBe("Something new happened");
    expect(displayAuditAction("BRANCH_CREATED", "ar")).toBe("إنشاء فرع");
  });
});
