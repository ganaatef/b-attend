import { describe, expect, it } from "vitest";
import { getPlanHrFeaturesForSlug } from "@/lib/hr/feature-gates";

describe("HR feature gates", () => {
  it("lets a trial company try every HR feature the per-employee plan includes", () => {
    const trial = getPlanHrFeaturesForSlug("trial");
    const perEmployee = getPlanHrFeaturesForSlug("per-employee");
    expect([...trial].sort()).toEqual([...perEmployee].sort());
    for (const feature of ["hr_core", "hr_leave", "hr_documents", "hr_payroll"] as const) {
      expect(trial).toContain(feature);
    }
  });

  it("includes salary advances in every plan", () => {
    for (const plan of ["trial", "starter", "growth", "pro", "per-employee", "enterprise"]) {
      expect(getPlanHrFeaturesForSlug(plan)).toContain("hr_advances");
    }
  });

  it("gives an unknown plan nothing", () => {
    expect(getPlanHrFeaturesForSlug("no-such-plan")).toEqual([]);
  });
});
