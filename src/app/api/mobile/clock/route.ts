import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { resolvePunchRules } from "@/lib/attendance/clock-policy";
import { geofenceReviewRequired as needsGeofenceReview } from "@/lib/attendance/mission-rules";
import { canPairClockOut, resolveClockContext } from "@/lib/attendance/clock-context";
import { assessAttendanceTrust } from "@/lib/attendance/trust-engine";
import { attendanceTrustPolicyFromSettings } from "@/lib/attendance/trust-policy";
import { persistAttendanceTrustAssessment } from "@/lib/attendance/trust-persistence";
import {
  AttendanceVerificationProviderConfigurationError,
  getAttendanceVerificationProvider,
  missingAttendanceVerificationCapabilities,
  requiredAttendanceVerificationCapabilities,
  sanitizeAttendanceVerificationResult,
  type AttendanceVerificationResult,
} from "@/lib/attendance/verification-provider";
import {
  AttendanceVerificationChallengeError,
  consumeAttendanceVerificationChallenge,
  validateAttendanceVerificationChallenge,
} from "@/lib/attendance/verification-challenge";
import { consumeBiometricVerificationSession } from "@/lib/attendance/biometric-identity";
import { resolveMockLocationRisk } from "@/lib/attendance/location-signals";
import { checkClockDevice, deviceFromHeaders, deviceLockMode } from "@/lib/attendance/device-lock";
import { suspensionOn } from "@/lib/hr/investigations";
import { formatTenantTime } from "@/lib/time/tenant-time";

/** An offline punch may be sent up to this long after it was made on the phone. */
const OFFLINE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Allowed phone-clock drift into the future. */
const OFFLINE_FUTURE_SKEW_MS = 2 * 60 * 1000;

const VerificationSchema = z.object({
  challengeId: z.string().min(1),
  challenge: z.string().min(20).max(512),
  deviceIntegrityToken: z.string().min(8).max(20_000).optional(),
  locationIntegrityToken: z.string().min(8).max(20_000).optional(),
  biometricToken: z.string().min(8).max(20_000).optional(),
}).strict().refine(
  (value) => Boolean(value.deviceIntegrityToken || value.locationIntegrityToken || value.biometricToken),
  { message: "Verification evidence is required" },
);

const LocationSignalsSchema = z.object({
  isMocked: z.boolean(),
}).strict();

const ClockSchema = z.object({
  type: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(10_000).optional(),
  idempotencyKey: z.string().uuid(),
  verification: VerificationSchema.optional(),
  locationSignals: LocationSignalsSchema.optional(),
  /**
   * Set when the phone had no internet: the time the employee pressed the
   * button. The punch is saved at that time and always goes to manager review,
   * because the phone's clock can't be trusted.
   */
  offlineCapturedAt: z.string().datetime({ offset: true }).optional(),
}).strict();

const replaySelect = {
  id: true,
  type: true,
  timestamp: true,
  status: true,
  insideGeofence: true,
  distanceMeters: true,
  deviceInfo: true,
  trustAssessment: {
    select: {
      score: true,
      riskLevel: true,
      decision: true,
      policyVersion: true,
      reviewStatus: true,
    },
  },
} as const;

function storedTrust(deviceInfo: string | null) {
  if (!deviceInfo) return null;
  try {
    const parsed = JSON.parse(deviceInfo) as { trust?: unknown };
    return parsed.trust ?? null;
  } catch {
    return null;
  }
}

function replayResponse(punch: Prisma.PunchGetPayload<{ select: typeof replaySelect }>) {
  const { deviceInfo, trustAssessment, ...response } = punch;
  return NextResponse.json({
    ...response,
    trust: trustAssessment ?? storedTrust(deviceInfo),
    idempotentReplay: true,
  });
}

function challengeErrorResponse(error: AttendanceVerificationChallengeError) {
  if (error.code === "CHALLENGE_ALREADY_USED") {
    return NextResponse.json({ error: "VERIFICATION_CHALLENGE_ALREADY_USED" }, { status: 409 });
  }
  if (error.code === "CHALLENGE_EXPIRED") {
    return NextResponse.json({ error: "VERIFICATION_CHALLENGE_EXPIRED" }, { status: 410 });
  }
  return NextResponse.json({ error: "VERIFICATION_CHALLENGE_INVALID" }, { status: 400 });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = ClockSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const input = parsed.data;

  const punchId = `mobile:${context.employee.id}:${input.idempotencyKey}`;
  const duplicate = await db.punch.findUnique({ where: { id: punchId }, select: replaySelect });
  if (duplicate) {
    if (duplicate.type !== input.type) {
      return NextResponse.json({ error: "IDEMPOTENCY_KEY_REUSED" }, { status: 409 });
    }
    return replayResponse(duplicate);
  }

  const serverNow = new Date();
  const capturedAt = input.offlineCapturedAt ? new Date(input.offlineCapturedAt) : null;
  if (capturedAt) {
    if (capturedAt.getTime() > serverNow.getTime() + OFFLINE_FUTURE_SKEW_MS) {
      return NextResponse.json({ error: "OFFLINE_TIME_INVALID" }, { status: 422 });
    }
    if (capturedAt.getTime() < serverNow.getTime() - OFFLINE_MAX_AGE_MS) {
      return NextResponse.json({ error: "OFFLINE_TOO_OLD" }, { status: 422 });
    }
    // Something was already recorded after this moment (another punch, or a
    // manager's entry): saving it now would break the in/out order.
    const later = await db.punch.findFirst({
      where: { companyId: context.employee.companyId, employeeId: context.employee.id, status: { not: "REJECTED" }, timestamp: { gt: capturedAt } },
      select: { id: true },
    });
    if (later) return NextResponse.json({ error: "OFFLINE_OUT_OF_ORDER" }, { status: 409 });
  }

  // The punch joins the shift whose window contains now (a clock-out joins
  // its open clock-in's day), so night shifts can clock out after midnight.
  // An offline punch is placed at the moment it was made on the phone.
  const [settings, clock] = await Promise.all([
    db.companySettings.findUnique({ where: { companyId: context.employee.companyId } }),
    resolveClockContext({ companyId: context.employee.companyId, employeeId: context.employee.id, now: capturedAt ?? undefined }),
  ]);
  const { now } = clock;
  const { dayKey, schedule } = clock.forType(input.type);

  if (settings && (!settings.enableMobileClock || !settings.enableEmployeeSelfService)) {
    return NextResponse.json({ error: "MOBILE_CLOCK_DISABLED" }, { status: 403 });
  }
  if (schedule?.shiftPolicy && !schedule.shiftPolicy.allowsMobileClockIn) {
    return NextResponse.json({ error: "MOBILE_CLOCK_DISABLED" }, { status: 403 });
  }
  // Work rules: nobody needs a schedule to clock in. Only a day off or public
  // holiday can be refused, by the employee's department. Location is checked against the
  // employee's own branch, or the nearest branch for "any branch" employees.
  const rules = await resolvePunchRules({
    employee: context.employee,
    userRole: "EMPLOYEE",
    dayKey,
    hasSchedule: !!schedule,
    latitude: input.latitude,
    longitude: input.longitude,
  });
  // Whoever is already on the clock can always clock out.
  if (rules.decision === "NO_SCHEDULE" && !(input.type === "CLOCK_OUT" && clock.onTheClock)) {
    return NextResponse.json({ error: "NO_SCHEDULE", dayType: rules.dayType }, { status: 422 });
  }
  if (input.type === "CLOCK_IN" && clock.onTheClock) {
    return NextResponse.json({ error: "ALREADY_CLOCKED_IN" }, { status: 409 });
  }
  if (input.type === "CLOCK_OUT" && !canPairClockOut(clock.lastPunch, now, clock.lastPunchSchedule, clock.maxShiftMinutes)) {
    return NextResponse.json({ error: "CLOCK_IN_REQUIRED" }, { status: 409 });
  }

  if (await suspensionOn(context.employee.companyId, context.employee.id, dayKey)) {
    return NextResponse.json({ error: "SUSPENDED" }, { status: 403 });
  }
  // The iPhone (Home Screen) version runs in a browser and follows the website's rules.
  const from = deviceFromHeaders(request.headers);
  const device = await checkClockDevice({ employee: { id: context.employee.id, companyId: context.employee.companyId, userId: context.user.id }, mode: deviceLockMode(settings?.deviceLockMode), device: from, channel: from.id?.startsWith("web:") ? "WEB" : "APP" });
  if (!device.ok) return NextResponse.json({ error: device.code }, { status: 403 });

  const trustPolicy = attendanceTrustPolicyFromSettings(settings);
  let verificationProvider;
  try {
    verificationProvider = getAttendanceVerificationProvider();
  } catch (error) {
    if (error instanceof AttendanceVerificationProviderConfigurationError) {
      return NextResponse.json({ error: "VERIFICATION_PROVIDER_MISCONFIGURED" }, { status: 503 });
    }
    throw error;
  }

  const requiredCapabilities = requiredAttendanceVerificationCapabilities(trustPolicy, "MOBILE_APP");
  const missingCapabilities = missingAttendanceVerificationCapabilities(verificationProvider, requiredCapabilities);
  if (missingCapabilities.length > 0) {
    return NextResponse.json(
      { error: "VERIFICATION_PROVIDER_UNAVAILABLE", missingCapabilities },
      { status: 503 },
    );
  }
  // Offline punches can't fetch a verification challenge; they are reviewed by a manager instead.
  if (requiredCapabilities.length > 0 && !input.verification && !capturedAt) {
    return NextResponse.json(
      { error: "VERIFICATION_REQUIRED", requiredCapabilities },
      { status: 422 },
    );
  }

  let verificationResult: AttendanceVerificationResult | null = null;
  if (input.verification) {
    if (verificationProvider.capabilities.length === 0) {
      return NextResponse.json({ error: "VERIFICATION_NOT_SUPPORTED" }, { status: 422 });
    }
    try {
      await validateAttendanceVerificationChallenge({
        id: input.verification.challengeId,
        challenge: input.verification.challenge,
        companyId: context.employee.companyId,
        employeeId: context.employee.id,
        userId: context.user.id,
        providerKey: verificationProvider.key,
      });
    } catch (error) {
      if (error instanceof AttendanceVerificationChallengeError) return challengeErrorResponse(error);
      throw error;
    }

    try {
      const verified = await verificationProvider.verify({
        companyId: context.employee.companyId,
        employeeId: context.employee.id,
        userId: context.user.id,
        challengeId: input.verification.challengeId,
        challenge: input.verification.challenge,
        requiredCapabilities,
        evidence: {
          deviceIntegrityToken: input.verification.deviceIntegrityToken,
          locationIntegrityToken: input.verification.locationIntegrityToken,
          biometricToken: input.verification.biometricToken,
        },
      });
      if (verified.provider !== verificationProvider.key) {
        return NextResponse.json({ error: "VERIFICATION_PROVIDER_INVALID_RESPONSE" }, { status: 503 });
      }
      if (
        verified.faceMatchScore != null &&
        (!Number.isFinite(verified.faceMatchScore) || verified.faceMatchScore < 0 || verified.faceMatchScore > 1)
      ) {
        return NextResponse.json({ error: "VERIFICATION_PROVIDER_INVALID_RESPONSE" }, { status: 503 });
      }
      verificationResult = verified;
    } catch {
      return NextResponse.json({ error: "VERIFICATION_PROVIDER_FAILED" }, { status: 503 });
    }
  }

  const location = rules.location!;
  const { distanceMeters, insideGeofence } = location;
  const punchBranchId = location.branchId ?? context.employee.branchId;
  // Outside the geofence on an approved mission day: accepted (the distance
  // rule is waived for the mission only). A mocked location is still rejected.
  const missionId = !insideGeofence ? rules.missionId : null;

  const mockLocationRisk = resolveMockLocationRisk({
    providerMockLocationRisk: verificationResult?.mockLocationRisk,
    deviceTrusted: verificationResult?.deviceTrusted,
    locationSignals: input.locationSignals,
  });

  const trust = assessAttendanceTrust({
    source: "MOBILE_APP",
    insideGeofence,
    distanceMeters,
    accuracyMeters: input.accuracyMeters ?? null,
    deviceTrusted: verificationResult?.deviceTrusted ?? null,
    mockLocationRisk,
    faceMatchScore: verificationResult?.faceMatchScore ?? null,
    livenessPassed: verificationResult?.livenessPassed ?? null,
    onApprovedMission: !!missionId,
  }, trustPolicy);

  const geofenceReviewRequired = needsGeofenceReview({
    insideGeofence,
    onApprovedMission: !!missionId,
    requireApprovalOutsideGeofence: settings?.requireApprovalOutsideGeofence ?? true,
  });
  const needsApproval = trust.decision === "REVIEW" || geofenceReviewRequired || !!capturedAt;
  const punchStatus = trust.decision === "REJECT"
    ? "REJECTED" as const
    : needsApproval
      ? "NEEDS_APPROVAL" as const
      : "ACCEPTED" as const;

  const persistedTrust = {
    policyVersion: trust.policyVersion,
    score: trust.score,
    riskLevel: trust.riskLevel,
    decision: trust.decision,
    criticalRisk: trust.criticalRisk,
    signals: trust.signals,
  };
  const sanitizedVerification = sanitizeAttendanceVerificationResult(verificationResult);
  const verificationAudit = {
    challengeId: input.verification?.challengeId ?? null,
    result: sanitizedVerification,
  };
  const deviceInfo = JSON.stringify({
    platform: "MOBILE_APP",
    idempotencyKey: input.idempotencyKey,
    accuracyMeters: input.accuracyMeters ?? null,
    locationSignals: input.locationSignals ?? null,
    verification: verificationAudit,
    trust: persistedTrust,
    ...(capturedAt ? { offline: { capturedAt: capturedAt.toISOString(), syncedAt: serverNow.toISOString() } } : {}),
  });
  const offlineReason = capturedAt
    ? `بصمة دون اتصال: سُجّلت على الهاتف ${formatTenantTime(capturedAt, clock.timeZone, "ar-EG")} وأُرسلت ${formatTenantTime(serverNow, clock.timeZone, "ar-EG")}`
    : null;
  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? "TeamLano";

  let punch;
  let approvalRequestId: string | null = null;
  try {
    const result = await db.$transaction(async (tx) => {
      if (input.verification) {
        await consumeAttendanceVerificationChallenge(tx, {
          id: input.verification.challengeId,
          companyId: context.employee.companyId,
          employeeId: context.employee.id,
          userId: context.user.id,
        });
        if (input.verification.biometricToken) {
          await consumeBiometricVerificationSession(tx, {
            id: input.verification.biometricToken,
            companyId: context.employee.companyId,
            employeeId: context.employee.id,
            userId: context.user.id,
            attendanceChallengeId: input.verification.challengeId,
          });
        }
      }

      const created = await tx.punch.create({
        data: {
          id: punchId,
          companyId: context.employee.companyId,
          employeeId: context.employee.id,
          branchId: punchBranchId,
          scheduleId: schedule?.id,
          type: input.type,
          timestamp: now,
          latitude: input.latitude,
          longitude: input.longitude,
          distanceMeters,
          insideGeofence,
          source: "MOBILE_APP",
          status: punchStatus,
          deviceInfo,
          userAgent,
          missionId,
        },
      });

      await persistAttendanceTrustAssessment(tx, {
        companyId: context.employee.companyId,
        punchId: created.id,
        source: "MOBILE_APP",
        assessment: trust,
        reviewStatus: punchStatus === "NEEDS_APPROVAL" ? "PENDING" : "NOT_REQUIRED",
        evidence: verificationAudit,
      });

      let requestId: string | null = null;
      if (punchStatus === "NEEDS_APPROVAL") {
        const approval = await tx.approvalRequest.create({
          data: {
            companyId: context.employee.companyId,
            employeeId: context.employee.id,
            branchId: context.employee.branchId,
            date: dayKey,
            type: insideGeofence ? "ATTENDANCE_ADJUSTMENT" : "OUTSIDE_GEOFENCE",
            reason: offlineReason
              ? `${offlineReason}${insideGeofence ? "" : ` — خارج نطاق العمل (${Math.round(distanceMeters)}م)`}`
              : insideGeofence
              ? `Attendance Trust Engine review (${trust.riskLevel}, ${trust.score}/100)`
              : `Outside geofence (${Math.round(distanceMeters)}m) — Trust ${trust.score}/100`,
            originalData: JSON.stringify({
              punchType: input.type,
              latitude: input.latitude,
              longitude: input.longitude,
              distanceMeters,
              insideGeofence,
              ...(capturedAt ? { offlineCapturedAt: capturedAt.toISOString(), syncedAt: serverNow.toISOString() } : {}),
            }),
            requestedData: JSON.stringify({ trust: persistedTrust, verification: verificationAudit }),
            status: "PENDING",
            requestedById: context.user.id,
            relatedPunchId: created.id,
          },
        });
        requestId = approval.id;
      }

      await tx.auditLog.create({
        data: {
          companyId: context.employee.companyId,
          actorId: context.user.id,
          actorEmail: context.user.email,
          action: input.type,
          entityType: "Punch",
          entityId: created.id,
          reason: capturedAt ? "TeamLano mobile app (offline punch)" : "TeamLano mobile app",
          userAgent,
          afterData: JSON.stringify({
            insideGeofence,
            distanceMeters,
            status: created.status,
            trustScore: trust.score,
            trustRisk: trust.riskLevel,
            trustDecision: trust.decision,
            trustPolicyVersion: trust.policyVersion,
            verificationProvider: sanitizedVerification?.provider ?? "none",
            verificationChallengeId: input.verification?.challengeId ?? null,
            approvalRequestId: requestId,
            atBranchId: punchBranchId,
            atOtherBranch: location.atOtherBranch,
            dayType: rules.dayType,
            workRule: rules.decision,
            missionId,
            offlineCapturedAt: capturedAt?.toISOString() ?? null,
          }),
        },
      });

      return { created, requestId };
    });
    punch = result.created;
    approvalRequestId = result.requestId;
  } catch (error) {
    if (error instanceof AttendanceVerificationChallengeError) return challengeErrorResponse(error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const replay = await db.punch.findUnique({ where: { id: punchId }, select: replaySelect });
      if (replay) {
        if (replay.type !== input.type) {
          return NextResponse.json({ error: "IDEMPOTENCY_KEY_REUSED" }, { status: 409 });
        }
        return replayResponse(replay);
      }
    }
    throw error;
  }

  await recalculateAttendanceDay({ employeeId: context.employee.id, date: dayKey, timeZone: clock.timeZone });

  return NextResponse.json({
    id: punch.id,
    type: punch.type,
    timestamp: punch.timestamp,
    status: punch.status,
    insideGeofence,
    distanceMeters,
    branchId: punchBranchId,
    atOtherBranch: location.atOtherBranch,
    dayType: rules.dayType,
    restDayWork: rules.decision === "REST_DAY_WORK" || rules.decision === "HOLIDAY_WORK",
    missionId,
    // Outside the work area with no approved mission (and no mocked location):
    // the app can offer "Request a mission" (POST /api/mobile/missions).
    ...(!insideGeofence && !missionId && mockLocationRisk !== "HIGH"
      ? { code: "OUTSIDE_WORK_AREA", suggestedAction: "REQUEST_MISSION" }
      : {}),
    approvalRequestId,
    verification: sanitizedVerification
      ? { provider: sanitizedVerification.provider, verifiedAt: sanitizedVerification.verifiedAt }
      : null,
    trust: {
      score: trust.score,
      riskLevel: trust.riskLevel,
      decision: trust.decision,
      reasons: trust.reasons,
      policyVersion: trust.policyVersion,
      reviewStatus: punchStatus === "NEEDS_APPROVAL" ? "PENDING" : "NOT_REQUIRED",
    },
    approvalRequired: punchStatus === "NEEDS_APPROVAL",
    offline: !!capturedAt,
  }, { status: 201 });
}
