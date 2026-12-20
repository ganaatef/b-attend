import { describe, expect, it } from "vitest";

import { clocksAtAnyBranch, locatePunch, type BranchGeo } from "@/lib/attendance/branch-geofence";

// Two Cairo branches about 5 km apart.
const downtown: BranchGeo = { id: "downtown", latitude: 30.0444, longitude: 31.2357, geofenceRadius: 150 };
const zamalek: BranchGeo = { id: "zamalek", latitude: 30.0626, longitude: 31.2197, geofenceRadius: 150 };
const noPin: BranchGeo = { id: "no-pin", latitude: null, longitude: null, geofenceRadius: 150 };

describe("who clocks at any branch", () => {
  it("managers by role, or an employee HR flagged", () => {
    expect(clocksAtAnyBranch(false, "BRANCH_MANAGER")).toBe(true);
    expect(clocksAtAnyBranch(false, "HR_ADMIN")).toBe(true);
    expect(clocksAtAnyBranch(false, "COMPANY_OWNER")).toBe(true);
    expect(clocksAtAnyBranch(true, "EMPLOYEE")).toBe(true);
    expect(clocksAtAnyBranch(false, "EMPLOYEE")).toBe(false);
    expect(clocksAtAnyBranch(false, null)).toBe(false);
  });
});

describe("nearest-branch geofence", () => {
  it("a regular employee at another branch is checked against their own branch (outside)", () => {
    const at = locatePunch({ latitude: zamalek.latitude!, longitude: zamalek.longitude!, ownBranch: downtown, companyBranches: [downtown, zamalek], anyBranch: false });
    expect(at.branchId).toBe("downtown");
    expect(at.insideGeofence).toBe(false);
    expect(at.distanceMeters).toBeGreaterThan(1000);
    expect(at.atOtherBranch).toBe(false);
  });

  it("an any-branch employee is matched to the branch whose geofence contains the punch", () => {
    const at = locatePunch({ latitude: zamalek.latitude!, longitude: zamalek.longitude! + 0.0005, ownBranch: downtown, companyBranches: [downtown, zamalek], anyBranch: true });
    expect(at.branchId).toBe("zamalek");
    expect(at.insideGeofence).toBe(true);
    expect(at.atOtherBranch).toBe(true);
  });

  it("outside every branch, the nearest one is used and the punch stays outside", () => {
    const at = locatePunch({ latitude: 30.07, longitude: 31.215, ownBranch: downtown, companyBranches: [downtown, zamalek], anyBranch: true });
    expect(at.branchId).toBe("zamalek");
    expect(at.insideGeofence).toBe(false);
  });

  it("at their own branch nothing changes", () => {
    const at = locatePunch({ latitude: downtown.latitude!, longitude: downtown.longitude!, ownBranch: downtown, companyBranches: [zamalek, downtown], anyBranch: true });
    expect(at).toMatchObject({ branchId: "downtown", insideGeofence: true, atOtherBranch: false, distanceMeters: 0 });
  });

  it("branches without a pinned location are skipped; with none pinned the punch can't be checked", () => {
    expect(locatePunch({ latitude: 30, longitude: 31, ownBranch: noPin, companyBranches: [noPin], anyBranch: true }))
      .toEqual({ branchId: "no-pin", distanceMeters: 0, insideGeofence: true, atOtherBranch: false });
  });
});
