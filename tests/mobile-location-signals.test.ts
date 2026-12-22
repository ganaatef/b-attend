/**
 * Mobile mock-location signal: pure mapping plus the real /api/mobile/clock
 * handler with the database, session and verification provider mocked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveMockLocationRisk } from "@/lib/attendance/location-signals";
import { assessAttendanceTrust, DEFAULT_ATTENDANCE_TRUST_POLICY } from "@/lib/attendance/trust-engine";

describe("resolveMockLocationRisk", () => {
  it("treats a self-reported mocked location as HIGH risk regardless of device trust", () => {
    for (const deviceTrusted of [true, false, null, undefined]) {
      expect(resolveMockLocationRisk({
        providerMockLocationRisk: null,
        deviceTrusted,
        locationSignals: { isMocked: true },
      })).toBe("HIGH");
    }
  });

  it("escalates a provider NONE to HIGH when the device itself reports a mock", () => {
    expect(resolveMockLocationRisk({
      providerMockLocationRisk: "NONE",
      deviceTrusted: true,
      locationSignals: { isMocked: true },
    })).toBe("HIGH");
  });

  it("believes isMocked=false only when device integrity was verified", () => {
    expect(resolveMockLocationRisk({
      providerMockLocationRisk: null,
      deviceTrusted: true,
      locationSignals: { isMocked: false },
    })).toBe("NONE");
  });

  it("keeps a provider risk over the client's own negative observation", () => {
    expect(resolveMockLocationRisk({
      providerMockLocationRisk: "MEDIUM",
      deviceTrusted: true,
      locationSignals: { isMocked: false },
    })).toBe("MEDIUM");
  });

  it("leaves the risk unchanged when isMocked=false is not backed by a trusted device", () => {
    for (const deviceTrusted of [false, null, undefined]) {
      expect(resolveMockLocationRisk({
        providerMockLocationRisk: null,
        deviceTrusted,
        locationSignals: { isMocked: false },
      })).toBeNull();
    }
    expect(resolveMockLocationRisk({
      providerMockLocationRisk: "LOW",
      deviceTrusted: false,
      locationSignals: { isMocked: false },
    })).toBe("LOW");
  });

  it("behaves exactly as before when the app sends no location signals", () => {
    expect(resolveMockLocationRisk({ providerMockLocationRisk: null, deviceTrusted: true, locationSignals: undefined })).toBeNull();
    expect(resolveMockLocationRisk({ providerMockLocationRisk: "LOW", deviceTrusted: null, locationSignals: null })).toBe("LOW");
  });

  it("produces a critical trust signal for a mocked punch", () => {
    const risk = resolveMockLocationRisk({ providerMockLocationRisk: null, deviceTrusted: null, locationSignals: { isMocked: true } });
    const byDefault = assessAttendanceTrust({ source: "MOBILE_APP", insideGeofence: true, accuracyMeters: 5, mockLocationRisk: risk });
    expect(byDefault.criticalRisk).toBe(true);
    expect(byDefault.decision).toBe("REJECT");

    const blocking = assessAttendanceTrust(
      { source: "MOBILE_APP", insideGeofence: true, accuracyMeters: 5, mockLocationRisk: risk },
      { ...DEFAULT_ATTENDANCE_TRUST_POLICY, blockCriticalRisk: true },
    );
    expect(blocking.decision).toBe("REJECT");
  });
});

// ---------------------------------------------------------------------------
// Route-level behaviour
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => {
  const tx = {
    punch: { create: vi.fn() },
    approvalRequest: { create: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  return {
    tx,
    db: {
      punch: { findUnique: vi.fn(), findFirst: vi.fn() },
      companySettings: { findUnique: vi.fn() },
      schedule: { findUnique: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
      // Work rules lookups: no public holidays, no department rule, no other branches.
      publicHoliday: { findMany: vi.fn(async () => []) },
      department: { findFirst: vi.fn(async () => null) },
      branch: { findMany: vi.fn(async () => []) },
      missionRequest: { findFirst: vi.fn(async () => null) },
      // Not suspended, and no phone registered yet (these requests send no phone id).
      investigation: { findFirst: vi.fn(async () => null) },
      employeeDevice: { findUnique: vi.fn(async () => null) },
      $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    },
    requireMobileEmployee: vi.fn(),
    persistTrust: vi.fn(),
    provider: {
      key: "google_play_integrity",
      capabilities: ["DEVICE_INTEGRITY"] as const,
      verify: vi.fn(),
    },
    useProvider: { value: false },
  };
});

vi.mock("@/lib/db", () => ({ db: mocks.db }));
vi.mock("@/lib/auth/mobile", () => ({ requireMobileEmployee: mocks.requireMobileEmployee }));
vi.mock("@/lib/attendance/trust-persistence", () => ({ persistAttendanceTrustAssessment: mocks.persistTrust }));
vi.mock("@/lib/attendance/engine", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/attendance/engine")>()),
  recalculateAttendanceDay: vi.fn(),
}));
vi.mock("@/lib/attendance/verification-challenge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/attendance/verification-challenge")>()),
  validateAttendanceVerificationChallenge: vi.fn(async () => undefined),
  consumeAttendanceVerificationChallenge: vi.fn(async () => undefined),
}));
vi.mock("@/lib/attendance/verification-provider", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/attendance/verification-provider")>();
  return {
    ...actual,
    getAttendanceVerificationProvider: () =>
      mocks.useProvider.value ? mocks.provider : actual.getAttendanceVerificationProvider(),
  };
});

import { NextRequest } from "next/server";
import { POST } from "@/app/api/mobile/clock/route";

const employeeContext = {
  user: { id: "user-1", email: "emp@test.com", name: "Emp", companyId: "tenant-1" },
  employee: {
    id: "emp-1",
    companyId: "tenant-1",
    fullName: "Emp",
    arabicName: null,
    jobTitle: null,
    branchId: "branch-1",
    branch: { id: "branch-1", name: "HQ", latitude: 30.0444, longitude: 31.2357, geofenceRadius: 150 },
    defaultShiftPolicy: { id: "shift-1", allowsMobileClockIn: true, allowNoScheduleClockIn: true },
  },
};

function clockRequest(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/mobile/clock", {
    method: "POST",
    headers: { authorization: "Bearer test", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function baseBody(extra: Record<string, unknown> = {}) {
  return {
    type: "CLOCK_IN",
    latitude: 30.0444,
    longitude: 31.2357,
    accuracyMeters: 6,
    idempotencyKey: crypto.randomUUID(),
    ...extra,
  };
}

function mockSignal(): { state: string } | undefined {
  const call = mocks.persistTrust.mock.calls.at(-1);
  return call?.[1].assessment.signals.find((signal: { key: string }) => signal.key === "mock_location");
}

describe("POST /api/mobile/clock locationSignals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useProvider.value = false;
    mocks.requireMobileEmployee.mockResolvedValue(employeeContext);
    mocks.db.punch.findUnique.mockResolvedValue(null);
    mocks.db.punch.findFirst.mockResolvedValue(null);
    mocks.db.companySettings.findUnique.mockResolvedValue(null);
    mocks.db.schedule.findUnique.mockResolvedValue(null);
    mocks.db.schedule.findMany.mockResolvedValue([]);
    mocks.tx.punch.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ ...data }));
    mocks.tx.approvalRequest.create.mockResolvedValue({ id: "approval-1" });
  });

  it("rejects unknown keys inside locationSignals (schema stays strict)", async () => {
    const response = await POST(clockRequest(baseBody({ locationSignals: { isMocked: false, deviceTrusted: true } })));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "INVALID_REQUEST" });
  });

  it("rejects a non-boolean isMocked", async () => {
    const response = await POST(clockRequest(baseBody({ locationSignals: { isMocked: "no" } })));
    expect(response.status).toBe(400);
  });

  it("keeps the old behaviour when locationSignals is omitted", async () => {
    const response = await POST(clockRequest(baseBody()));
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.status).toBe("ACCEPTED");
    expect(mockSignal()?.state).toBe("UNKNOWN");
  });

  it("rejects a self-reported mocked punch under the default policy", async () => {
    const response = await POST(clockRequest(baseBody({ locationSignals: { isMocked: true } })));
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.status).toBe("REJECTED");
    expect(body.trust.decision).toBe("REJECT");
    expect(body.trust.riskLevel).toBe("CRITICAL");
    expect(body.trust.reasons).toContain("High mock-location risk signal detected");
    expect(mockSignal()?.state).toBe("FAIL");
    const deviceInfo = JSON.parse(mocks.tx.punch.create.mock.calls[0][0].data.deviceInfo);
    expect(deviceInfo.locationSignals).toEqual({ isMocked: true });
  });

  it("rejects a self-reported mocked punch when the tenant blocks critical risk", async () => {
    mocks.db.companySettings.findUnique.mockResolvedValue({
      enableMobileClock: true,
      enableEmployeeSelfService: true,
      trustBlockCriticalRisk: true,
    });
    const response = await POST(clockRequest(baseBody({ locationSignals: { isMocked: true } })));
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.status).toBe("REJECTED");
    expect(body.trust.decision).toBe("REJECT");
  });

  it("does not trust isMocked=false without a verified device", async () => {
    const response = await POST(clockRequest(baseBody({ locationSignals: { isMocked: false } })));
    expect(response.status).toBe(201);
    expect(mockSignal()?.state).toBe("UNKNOWN");
  });

  it("records NONE when isMocked=false is backed by a verified Play Integrity verdict", async () => {
    mocks.useProvider.value = true;
    mocks.provider.verify.mockResolvedValue({
      provider: "google_play_integrity",
      verifiedAt: new Date().toISOString(),
      deviceTrusted: true,
      mockLocationRisk: null,
      faceMatchScore: null,
      livenessPassed: null,
      references: {},
    });
    const response = await POST(clockRequest(baseBody({
      locationSignals: { isMocked: false },
      verification: {
        challengeId: "challenge-1",
        challenge: "x".repeat(43),
        deviceIntegrityToken: "opaque-play-integrity-token",
      },
    })));
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.status).toBe("ACCEPTED");
    expect(mockSignal()?.state).toBe("PASS");
  });

  it("still flags a mock when Play Integrity passed but the device reports a mocked fix", async () => {
    mocks.useProvider.value = true;
    mocks.provider.verify.mockResolvedValue({
      provider: "google_play_integrity",
      verifiedAt: new Date().toISOString(),
      deviceTrusted: true,
      mockLocationRisk: null,
      faceMatchScore: null,
      livenessPassed: null,
      references: {},
    });
    const response = await POST(clockRequest(baseBody({
      locationSignals: { isMocked: true },
      verification: {
        challengeId: "challenge-1",
        challenge: "x".repeat(43),
        deviceIntegrityToken: "opaque-play-integrity-token",
      },
    })));
    const body = await response.json();
    expect(body.status).toBe("REJECTED");
    expect(mockSignal()?.state).toBe("FAIL");
  });
});
