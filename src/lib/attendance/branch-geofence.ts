/**
 * Which branch a punch is checked against (pure, no database).
 *
 * Regular employees are bound to their own branch. Managers (branch manager,
 * HR admin, company owner) and employees HR marked "can clock at any branch"
 * are checked against the company's branches: the nearest branch whose
 * geofence contains the punch, else the nearest branch overall.
 */

import { haversineMeters, isInsideGeofence } from "./geo";

export interface BranchGeo {
  id: string;
  latitude: number | null;
  longitude: number | null;
  geofenceRadius: number;
}

export interface PunchLocation {
  /** The branch the punch was checked against (and is recorded at). */
  branchId: string | null;
  distanceMeters: number;
  insideGeofence: boolean;
  /** True when the punch was matched to a branch other than the employee's own. */
  atOtherBranch: boolean;
}

/** Roles whose staff may clock at any branch. */
export const ANY_BRANCH_ROLES = new Set(["BRANCH_MANAGER", "HR_ADMIN", "COMPANY_OWNER"]);

/** True for managers by role, or for an employee HR allowed to clock at any branch. */
export function clocksAtAnyBranch(canClockAtAnyBranch: boolean | null | undefined, userRole: string | null | undefined): boolean {
  return !!canClockAtAnyBranch || (!!userRole && ANY_BRANCH_ROLES.has(userRole));
}

function hasCoordinates(branch: BranchGeo | null | undefined): branch is BranchGeo & { latitude: number; longitude: number } {
  return !!branch && branch.latitude != null && branch.longitude != null;
}

export function locatePunch(input: {
  latitude: number;
  longitude: number;
  ownBranch: BranchGeo | null;
  /** Active company branches (used only when anyBranch is true). */
  companyBranches?: BranchGeo[];
  anyBranch: boolean;
}): PunchLocation {
  const { latitude, longitude, ownBranch } = input;
  const ownId = ownBranch?.id ?? null;

  const measure = (branch: BranchGeo & { latitude: number; longitude: number }) => {
    const distanceMeters = haversineMeters(latitude, longitude, branch.latitude, branch.longitude);
    return { branch, distanceMeters, inside: isInsideGeofence(distanceMeters, branch.geofenceRadius) };
  };

  if (input.anyBranch) {
    const candidates = [...(input.companyBranches ?? []), ...(ownBranch ? [ownBranch] : [])]
      .filter(hasCoordinates)
      .filter((b, i, all) => all.findIndex((x) => x.id === b.id) === i)
      .map(measure);
    if (candidates.length > 0) {
      const inside = candidates.filter((c) => c.inside).sort((a, b) => a.distanceMeters - b.distanceMeters);
      const pick = inside[0] ?? [...candidates].sort((a, b) => a.distanceMeters - b.distanceMeters)[0];
      return {
        branchId: pick.branch.id,
        distanceMeters: pick.distanceMeters,
        insideGeofence: pick.inside,
        atOtherBranch: pick.branch.id !== ownId,
      };
    }
  }

  if (hasCoordinates(ownBranch)) {
    const own = measure(ownBranch);
    return { branchId: ownId, distanceMeters: own.distanceMeters, insideGeofence: own.inside, atOtherBranch: false };
  }
  // A branch without a pinned location cannot be checked (existing behaviour).
  return { branchId: ownId, distanceMeters: 0, insideGeofence: true, atOtherBranch: false };
}
