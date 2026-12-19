import { describe, expect, it } from "vitest";

import { onboardingProgress } from "@/lib/onboarding/progress";

const EMPTY = { hasSettings: false, branches: 0, departments: 0, policies: 0, employees: 0, schedules: 0 };

describe("onboarding progress", () => {
  it("is incomplete for a brand-new company", () => {
    const progress = onboardingProgress(EMPTY);
    expect(progress.done).toBe(0);
    expect(progress.total).toBe(6);
    expect(progress.complete).toBe(false);
  });

  it("counts finished steps", () => {
    const progress = onboardingProgress({ ...EMPTY, hasSettings: true, branches: 1, employees: 3 });
    expect(progress.done).toBe(3);
    expect(progress.steps.find((step) => step.key === "policies")?.done).toBe(false);
  });

  it("is complete once every step has data", () => {
    expect(onboardingProgress({ hasSettings: true, branches: 1, departments: 2, policies: 1, employees: 5, schedules: 9 }).complete).toBe(true);
  });
});
