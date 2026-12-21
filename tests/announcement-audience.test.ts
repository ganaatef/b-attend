import { describe, expect, it } from "vitest";
import { announcementFingerprint, canManageAnnouncements } from "@/lib/notifications/announcements";

const now = new Date("2026-01-01T12:00:00Z");
const grant = {
  scopeType: "TENANT",
  revokedAt: null,
  expiresAt: null,
  role: { deletedAt: null, permissions: [{ permissionKey: "company.settings.manage" }] },
};

describe("announcement audience confirmation", () => {
  const employees = [{ companyId: "tenant-a", id: "employee-a" }, { companyId: "tenant-a", id: "employee-b" }];
  const hash = (rows: typeof employees, body = "Message") => announcementFingerprint("tenant", "actor", "branch-1", "Title", body, rows);

  it("uses membership, not just the preview count, and ignores recipient ordering", () => {
    expect(hash(employees)).toBe(hash([...employees].reverse()));
    expect(hash(employees)).not.toBe(hash([{ companyId: "tenant-a", id: "employee-c" }, employees[0]]));
    expect(hash(employees)).not.toBe(hash(employees, "Edited message"));
  });

  it("does not treat branch managers or scoped/revoked HR assignments as company-wide authority", () => {
    expect(canManageAnnouncements({ role: "COMPANY_OWNER", roleAssignments: [] }, now)).toBe(true);
    expect(canManageAnnouncements({ role: "HR_ADMIN", roleAssignments: [grant] }, now)).toBe(true);
    expect(canManageAnnouncements({ role: "BRANCH_MANAGER", roleAssignments: [grant] }, now)).toBe(false);
    expect(canManageAnnouncements({ role: "HR_ADMIN", roleAssignments: [{ ...grant, scopeType: "BRANCH" }] }, now)).toBe(false);
    expect(canManageAnnouncements({ role: "HR_ADMIN", roleAssignments: [{ ...grant, revokedAt: now }] }, now)).toBe(false);
    expect(canManageAnnouncements({ role: "HR_ADMIN", roleAssignments: [{ ...grant, expiresAt: now }] }, now)).toBe(false);
  });
});
