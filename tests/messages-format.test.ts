import { describe, expect, it } from "vitest";
import { createTranslator } from "use-intl/core";

import ar from "../messages/ar.json";
import en from "../messages/en.json";

describe("translated messages", () => {
  it("formats Arabic counts with proper plural forms", () => {
    const t = createTranslator({ locale: "ar", messages: ar });
    expect(t("subscription.trialActive", { days: 14 })).toBe("التجربة نشطة — متبقٍ 14 يومًا.");
    expect(t("subscription.trialActive", { days: 1 })).toBe("التجربة نشطة — متبقٍ يوم واحد.");
    expect(t("subscription.trialActive", { days: 5 })).toBe("التجربة نشطة — متبقٍ 5 أيام.");
    expect(t("admin.branchesCount", { count: 3 })).toBe("3 فروع");
    expect(t("admin.branchesCount", { count: 2 })).toBe("فرعان");
    expect(t("employees.count", { count: 120 })).toBe("120 موظفًا.");
    expect(t("employees.count", { count: 100 })).toBe("100 موظف.");
    expect(t("pricing.trialDays", { days: 14 })).toBe("تجربة مجانية لمدة 14 يومًا");
  });

  it("formats English counts with singular and plural", () => {
    const t = createTranslator({ locale: "en", messages: en });
    expect(t("subscription.trialActive", { days: 1 })).toBe("Trial active — 1 day remaining.");
    expect(t("employees.count", { count: 3 })).toBe("3 employees.");
    expect(t("branches.count", { count: 1 })).toBe("1 branch.");
  });
});

describe("size lines", () => {
  it("reads employees and branches naturally in Arabic", () => {
    const t = createTranslator({ locale: "ar", messages: ar });
    expect(t("adminLeads.sizeLine", { employees: 25, branches: 1 })).toBe("25 موظفًا · فرع واحد");
    expect(t("dashboard.branchCountShort", { count: 3 })).toBe("3 فروع");
  });
});
