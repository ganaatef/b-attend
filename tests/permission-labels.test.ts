import { describe, expect, it } from "vitest";

import { PERMISSIONS, PERMISSION_GROUPS, SYSTEM_ROLE_CODES } from "@/lib/auth/permission-catalog";
import {
  PERMISSION_LABELS,
  legacyRoleDisplayName,
  permissionGroupLabel,
  permissionLabel,
  roleDisplayName,
} from "@/lib/auth/permission-labels";
import { localizeAccessError } from "@/app/(tenant)/access/error-messages";

const ARABIC = /[\u0600-\u06FF]/;

describe("permission labels", () => {
  it("gives every catalog permission an English and an Arabic label", () => {
    for (const key of PERMISSIONS) {
      const label = PERMISSION_LABELS[key];
      expect(label, key).toBeDefined();
      expect(label.en).not.toContain(".");
      expect(label.ar).toMatch(ARABIC);
    }
  });

  it("never shows the raw key for a known permission", () => {
    expect(permissionLabel("leave.approve", true)).toBe("اعتماد الإجازات");
    expect(permissionLabel("company.view", false)).toBe("View company");
  });

  it("falls back to the key for an unknown permission", () => {
    expect(permissionLabel("future.permission", true)).toBe("future.permission");
  });

  it("labels every permission group in Arabic", () => {
    for (const group of PERMISSION_GROUPS) {
      expect(permissionGroupLabel(group.key, group.label, true)).toMatch(ARABIC);
    }
  });
});

describe("role display names", () => {
  it("translates built-in roles", () => {
    for (const code of Object.values(SYSTEM_ROLE_CODES)) {
      expect(roleDisplayName({ code, name: "x", isSystem: true }, true)).toMatch(ARABIC);
    }
    expect(roleDisplayName({ code: "HR_ADMIN", name: "HR Admin", isSystem: true }, true)).toBe("مسؤول الموارد البشرية");
  });

  it("keeps the name a company gave its custom role", () => {
    expect(roleDisplayName({ code: "OWNER", name: "Payroll Lead", isSystem: false }, true)).toBe("Payroll Lead");
  });

  it("translates legacy user roles", () => {
    expect(legacyRoleDisplayName("COMPANY_OWNER", true)).toBe("مالك الشركة");
    expect(legacyRoleDisplayName("SOMETHING_ELSE", false)).toBe("SOMETHING ELSE");
  });
});

describe("access error messages", () => {
  it("translates known errors and hides unknown English ones in Arabic", () => {
    expect(localizeAccessError("User not found.", true)).toBe("المستخدم غير موجود.");
    expect(localizeAccessError("Some zod message", true)).toMatch(ARABIC);
    expect(localizeAccessError("User not found.", false)).toBe("User not found.");
  });
});
