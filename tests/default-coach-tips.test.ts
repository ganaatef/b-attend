import { describe, expect, it } from "vitest";

import { DEFAULT_COACH_TIPS, defaultCoachTips } from "@/lib/coach/default-tips";

const ARABIC = /[\u0600-\u06FF]/;

describe("built-in coach tips", () => {
  it("has a useful library with unique keys", () => {
    expect(DEFAULT_COACH_TIPS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(DEFAULT_COACH_TIPS.map((tip) => tip.key)).size).toBe(DEFAULT_COACH_TIPS.length);
  });

  it("is written in both languages", () => {
    for (const tip of DEFAULT_COACH_TIPS) {
      expect(tip.ar.title).toMatch(ARABIC);
      expect(tip.ar.body).toMatch(ARABIC);
      expect(tip.en.title).not.toMatch(ARABIC);
      expect(tip.en.body.length).toBeGreaterThan(20);
    }
  });

  it("returns the reader's language shaped like a stored tip", () => {
    const [first] = defaultCoachTips("ar");
    expect(first.title).toMatch(ARABIC);
    expect(first.id.startsWith("builtin-")).toBe(true);
    expect(first.isSystemDefault).toBe(true);
    expect(defaultCoachTips("en")[0].title).not.toMatch(ARABIC);
  });
});
