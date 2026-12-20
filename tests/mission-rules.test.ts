import { describe, expect, it } from "vitest";

import { assessAttendanceTrust } from "@/lib/attendance/trust-engine";
import {
  canCancelMission,
  geofenceReviewRequired,
  missionCoversDay,
  missionRangesOverlap,
  validateMissionDates,
} from "@/lib/attendance/mission-rules";

const TODAY = "2026-12-21";

describe("mission dates", () => {
  it("a single day defaults the end to the start", () => {
    expect(validateMissionDates({ startYmd: TODAY, todayYmd: TODAY })).toEqual({ ok: true, startYmd: TODAY, endYmd: TODAY });
  });
  it("refuses bad ranges", () => {
    expect(validateMissionDates({ startYmd: "2026-12-22", endYmd: "2026-12-21", todayYmd: TODAY })).toEqual({ ok: false, error: "END_BEFORE_START" });
    expect(validateMissionDates({ startYmd: TODAY, endYmd: "2027-01-21", todayYmd: TODAY })).toEqual({ ok: false, error: "MISSION_TOO_LONG" });
    expect(validateMissionDates({ startYmd: "2026-12-10", todayYmd: TODAY })).toEqual({ ok: false, error: "MISSION_TOO_OLD" });
    expect(validateMissionDates({ startYmd: "2027-06-01", todayYmd: TODAY })).toEqual({ ok: false, error: "MISSION_TOO_FAR_AHEAD" });
    expect(validateMissionDates({ startYmd: "2026-02-30", todayYmd: TODAY })).toEqual({ ok: false, error: "INVALID_DATE" });
  });
  it("coverage and overlap", () => {
    expect(missionCoversDay({ startYmd: "2026-12-21", endYmd: "2026-12-23" }, "2026-12-23")).toBe(true);
    expect(missionCoversDay({ startYmd: "2026-12-21", endYmd: null }, "2026-12-22")).toBe(false);
    expect(missionRangesOverlap({ startYmd: "2026-12-21", endYmd: "2026-12-23" }, { startYmd: "2026-12-23", endYmd: "2026-12-25" })).toBe(true);
    expect(missionRangesOverlap({ startYmd: "2026-12-21", endYmd: "2026-12-22" }, { startYmd: "2026-12-23", endYmd: "2026-12-25" })).toBe(false);
  });
  it("can be cancelled while pending, or approved before it starts", () => {
    expect(canCancelMission({ status: "PENDING", startYmd: "2026-12-01" }, TODAY)).toBe(true);
    expect(canCancelMission({ status: "APPROVED", startYmd: "2026-12-22" }, TODAY)).toBe(true);
    expect(canCancelMission({ status: "APPROVED", startYmd: TODAY }, TODAY)).toBe(false);
    expect(canCancelMission({ status: "REJECTED", startYmd: "2026-12-30" }, TODAY)).toBe(false);
  });
});

describe("mission waiver of the geofence rules", () => {
  const far = { source: "MOBILE_APP" as const, insideGeofence: false, distanceMeters: 8000, accuracyMeters: 10, mockLocationRisk: "NONE" as const };

  it("without a mission, more than 1 km from the branch is rejected", () => {
    expect(assessAttendanceTrust(far).decision).toBe("REJECT");
  });

  it("on an approved mission, a far punch is accepted and needs no geofence review", () => {
    const trust = assessAttendanceTrust({ ...far, onApprovedMission: true });
    expect(trust.decision).toBe("ACCEPT");
    expect(trust.signals.find((s) => s.key === "geofence")?.state).toBe("PASS");
    expect(geofenceReviewRequired({ insideGeofence: false, onApprovedMission: true, requireApprovalOutsideGeofence: true })).toBe(false);
  });

  it("a mocked location is rejected even on an approved mission", () => {
    expect(assessAttendanceTrust({ ...far, onApprovedMission: true, mockLocationRisk: "HIGH" }).decision).toBe("REJECT");
  });

  it("outside without a mission still follows the company's review setting", () => {
    expect(geofenceReviewRequired({ insideGeofence: false, onApprovedMission: false, requireApprovalOutsideGeofence: true })).toBe(true);
    expect(geofenceReviewRequired({ insideGeofence: false, onApprovedMission: false, requireApprovalOutsideGeofence: false })).toBe(false);
    expect(geofenceReviewRequired({ insideGeofence: true, onApprovedMission: false, requireApprovalOutsideGeofence: true })).toBe(false);
  });
});
