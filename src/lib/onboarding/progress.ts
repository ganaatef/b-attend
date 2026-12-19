/**
 * Company setup progress, shared by the onboarding wizard and the dashboard's
 * "complete setup" card. Pure, so it is easy to test.
 */
export type OnboardingCounts = {
  hasSettings: boolean;
  branches: number;
  departments: number;
  policies: number;
  employees: number;
  schedules: number;
};

export type OnboardingStepKey = "profile" | "branch" | "departments" | "policies" | "employees" | "schedules";

export function onboardingSteps(counts: OnboardingCounts): Array<{ key: OnboardingStepKey; done: boolean }> {
  return [
    { key: "profile", done: counts.hasSettings },
    { key: "branch", done: counts.branches > 0 },
    { key: "departments", done: counts.departments > 0 },
    { key: "policies", done: counts.policies > 0 },
    { key: "employees", done: counts.employees > 0 },
    { key: "schedules", done: counts.schedules > 0 },
  ];
}

export function onboardingProgress(counts: OnboardingCounts) {
  const steps = onboardingSteps(counts);
  const done = steps.filter((step) => step.done).length;
  return { steps, done, total: steps.length, complete: done === steps.length };
}
