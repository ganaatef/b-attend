import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

describe("server components", () => {
  // An inline form action in a server component must be a server action.
  // /schedules crashed on every day with a schedule because its delete form
  // passed a plain function that called the browser's confirm().
  it("never pass a plain inline function as a form action", () => {
    const offenders: string[] = [];
    for (const file of walk(join(__dirname, "..", "src"))) {
      const src = readFileSync(file, "utf8");
      if (/^\s*["']use client["']/.test(src)) continue;
      for (const m of src.matchAll(/action=\{async\s*\([^)]*\)\s*=>\s*\{/g)) {
        const body = src.slice(m.index! + m[0].length, m.index! + m[0].length + 200);
        if (!/["']use server["']/.test(body)) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("schedule duration label", () => {
  const tAr = createTranslator({ locale: "ar", messages: ar, namespace: "schedules" });
  const tEn = createTranslator({ locale: "en", messages: en, namespace: "schedules" });
  it("reads naturally in Arabic and English", () => {
    expect(tAr("durationLabel", { h: 8, m: 0 })).toBe("8 ساعات");
    expect(tAr("durationLabel", { h: 8, m: 30 })).toBe("8 ساعات و30 دقيقة");
    expect(tAr("durationLabel", { h: 1, m: 0 })).toBe("ساعة");
    expect(tAr("durationLabel", { h: 12, m: 0 })).toBe("12 ساعة");
    expect(tEn("durationLabel", { h: 8, m: 0 })).toBe("8h");
    expect(tEn("durationLabel", { h: 7, m: 45 })).toBe("7h 45m");
  });
});
