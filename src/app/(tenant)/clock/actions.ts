"use server";

/**
 * B-Attend clock-in/out + kiosk Server Actions — Phase 4.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { resolvePunchRules } from "@/lib/attendance/clock-policy";
import { geofenceReviewRequired as needsGeofenceReview } from "@/lib/attendance/mission-rules";
import { assessAttendanceTrust } from "@/lib/attendance/trust-engine";
import { attendanceTrustPolicyFromSettings } from "@/lib/attendance/trust-policy";
import { persistAttendanceTrustAssessment } from "@/lib/attendance/trust-persistence";
import { canPairClockOut, resolveClockContext } from "@/lib/attendance/clock-context";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { checkClockDevice, deviceLockMode, type DeviceBlock } from "@/lib/attendance/device-lock";
import { suspensionOn } from "@/lib/hr/investigations";
import { validateKioskDevice, verifyKioskCredentials, KIOSK_DEVICE_ERROR } from "@/lib/kiosk/kiosk-auth";

/** Which browser this is, for "one device per employee" on the website. */
const WEB_DEVICE_COOKIE = "ba_device";
async function webDevice() {
  const jar = await cookies();
  let id = jar.get(WEB_DEVICE_COOKIE)?.value ?? "";
  if (!/^web:[0-9a-f-]{36}$/.test(id)) {
    id = `web:${randomUUID()}`;
    jar.set(WEB_DEVICE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 400 * 24 * 3600 });
  }
  return { id, label: "المتصفح" };
}
const DEVICE_ERRORS: Record<DeviceBlock, string> = {
  DEVICE_OF_COLLEAGUE: "This device is registered to another employee",
  DEVICE_CHANGED: "This isn't your registered phone. Your manager has to approve it first",
  DEVICE_ID_REQUIRED: "Clock in from your registered phone",
  USE_YOUR_PHONE: "Clock in from your registered phone",
};

const ClockSchema = z.object({
  employeeId: z.string().min(1),
  type: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracyMeters: z.coerce.number().min(0).max(10_000).optional(),
  source: z.enum(["MOBILE_WEB", "KIOSK"]).default("MOBILE_WEB"),
  deviceIdentifier: z.string().optional(),
  deviceSecret: z.string().optional(),
});

export async function clockAction(prev: any, formData: FormData) {
  try {
    const s = await getSession();
    if (!s) return { ok: false, error: "Not authenticated" };
    if (s.kind !== "tenant" || !s.tenantId) return { ok: false, error: "Not authenticated" };

    const parsed = ClockSchema.safeParse({
      employeeId: formData.get("employeeId"),
      type: formData.get("type"),
      latitude: formData.get("latitude"),
      longitude: formData.get("longitude"),
      accuracyMeters: formData.get("accuracyMeters") || undefined,
      source: formData.get("source") ?? "MOBILE_WEB",
      deviceIdentifier: formData.get("deviceIdentifier") || undefined,
      deviceSecret: formData.get("deviceSecret") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;

    const employee = await db.employee.findUnique({
      where: { id: d.employeeId, companyId: s.tenantId },
      include: {
        branch: true,
        defaultShiftPolicy: { select: { weekendDays: true, allowNoScheduleClockIn: true } },
        user: { select: { role: true } },
      },
    });
    if (!employee) return { ok: false, error: "Employee not found" };
    if (employee.status !== "ACTIVE") return { ok: false, error: "Employee is not active" };

    // Browser/mobile-web punches are permission-scoped. Employees can clock only
    // themselves; delegated users need attendance.manage in the employee's
    // branch/department scope. Kiosk punches use independent device credentials.
    if (d.source === "MOBILE_WEB") {
      const isSelf = employee.userId === s.sub;
      const decision = await evaluatePermission({
        companyId: s.tenantId,
        userId: s.sub,
        legacyRole: s.role,
        permission: isSelf ? "attendance.self.clock" : "attendance.manage",
        scope: {
          branchId: employee.branchId,
          departmentId: employee.departmentId,
          targetUserId: employee.userId,
        },
      });
      if (!decision.allowed) {
        return {
          ok: false,
          error: s.role === "EMPLOYEE" && !isSelf
            ? "You can only clock for yourself"
            : "You do not have permission to clock for this employee",
        };
      }
    }

    if (d.source === "KIOSK") {
      if (!employee.branchId) return { ok: false, error: "Employee has no assigned branch" };
      const device = await validateKioskDevice({
        tenantId: s.tenantId,
        branchId: employee.branchId,
        deviceIdentifier: d.deviceIdentifier,
        deviceSecret: d.deviceSecret,
      });
      if (!device.ok) return { ok: false, error: KIOSK_DEVICE_ERROR };
    }

    // The punch joins the shift whose window contains now (a clock-out joins
    // its open clock-in's day), so night shifts can clock out after midnight.
    const [clock, settings] = await Promise.all([
      resolveClockContext({ companyId: employee.companyId, employeeId: employee.id }),
      db.companySettings.findUnique({ where: { companyId: employee.companyId } }),
    ]);
    const { now } = clock;
    const { dayKey, schedule } = clock.forType(d.type);

    // Work rules (web self-service): rest-day / holiday work, and the branch
    // the punch is checked against (managers and "any branch" employees: the
    // nearest company branch). Kiosk punches stay bound to the kiosk's branch.
    const rules = await resolvePunchRules({
      employee,
      userRole: employee.user?.role ?? null,
      dayKey,
      hasSchedule: !!schedule,
      companyAllowsNoSchedule: !!settings?.allowNoScheduleClockIn,
      latitude: d.source === "MOBILE_WEB" ? d.latitude : null,
      longitude: d.source === "MOBILE_WEB" ? d.longitude : null,
    });
    // The web clock has always accepted unscheduled punches on working days
    // (they go to review). On a day off or holiday it follows the department's
    // rest-day setting.
    if (rules.decision === "NO_SCHEDULE" && rules.dayType !== "WORKDAY") {
      return { ok: false, error: "Clocking in on a day off isn't allowed for your department" };
    }

    if (await suspensionOn(s.tenantId, employee.id, dayKey)) return { ok: false, error: "You are suspended during the investigation, with full pay" };
    if (d.source === "MOBILE_WEB" && employee.userId === s.sub) {
      const device = await checkClockDevice({ employee: { id: employee.id, companyId: s.tenantId }, mode: deviceLockMode(settings?.deviceLockMode), device: await webDevice(), channel: "WEB" });
      if (!device.ok) return { ok: false, error: DEVICE_ERRORS[device.code] };
    }

    const location = rules.location;
    const distanceMeters = location?.distanceMeters ?? 0;
    const insideGeofence = location?.insideGeofence ?? true;
    const punchBranchId = location?.branchId ?? employee.branchId;
    const missionId = !insideGeofence ? rules.missionId : null;

    // Rejected punches are forensic records, not part of the employee's valid
    // clock sequence. Pending-review punches remain sequence-active to prevent
    // duplicate retries while a manager decision is outstanding.
    if (d.type === "CLOCK_IN" && clock.onTheClock) {
      return { ok: false, error: "Already clocked in. Clock out first." };
    }
    if (d.type === "CLOCK_OUT" && !canPairClockOut(clock.lastPunch, now, clock.lastPunchSchedule, clock.maxShiftMinutes)) {
      return { ok: false, error: "Cannot clock out without clocking in first." };
    }

    const trustPolicy = attendanceTrustPolicyFromSettings(settings);
    const trust = assessAttendanceTrust({
      source: d.source,
      insideGeofence,
      distanceMeters,
      accuracyMeters: d.source === "MOBILE_WEB" ? (d.accuracyMeters ?? null) : null,
      deviceTrusted: d.source === "KIOSK" ? true : null,
      onApprovedMission: !!missionId,
    }, trustPolicy);
    const geofenceReviewRequired = needsGeofenceReview({
      insideGeofence,
      onApprovedMission: !!missionId,
      requireApprovalOutsideGeofence: settings?.requireApprovalOutsideGeofence ?? true,
    });
    const needsApproval = trust.decision === "REVIEW" || geofenceReviewRequired;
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

    // Punch + trust evidence + review request are one atomic domain transition.
    const punch = await db.$transaction(async (tx) => {
      const created = await tx.punch.create({
        data: {
          companyId: employee.companyId,
          employeeId: employee.id,
          branchId: punchBranchId,
          scheduleId: schedule?.id,
          type: d.type,
          timestamp: now,
          latitude: d.latitude,
          longitude: d.longitude,
          distanceMeters,
          insideGeofence,
          source: d.source,
          status: punchStatus,
          deviceInfo: JSON.stringify({
            platform: d.source,
            accuracyMeters: d.accuracyMeters ?? null,
            trust: persistedTrust,
          }),
          userAgent: "server-action",
          missionId,
        },
      });

      await persistAttendanceTrustAssessment(tx, {
        companyId: employee.companyId,
        punchId: created.id,
        source: d.source,
        assessment: trust,
        reviewStatus: punchStatus === "NEEDS_APPROVAL" ? "PENDING" : "NOT_REQUIRED",
      });

      if (punchStatus === "NEEDS_APPROVAL") {
        await tx.approvalRequest.create({
          data: {
            companyId: employee.companyId,
            employeeId: employee.id,
            branchId: employee.branchId,
            date: dayKey,
            type: insideGeofence ? "ATTENDANCE_ADJUSTMENT" : "OUTSIDE_GEOFENCE",
            reason: insideGeofence
              ? `Attendance Trust Engine review (${trust.riskLevel}, ${trust.score}/100)`
              : `Outside geofence (${Math.round(distanceMeters)}m) — Trust ${trust.score}/100`,
            originalData: JSON.stringify({
              punchType: d.type,
              latitude: d.latitude,
              longitude: d.longitude,
              distanceMeters,
              insideGeofence,
            }),
            requestedData: JSON.stringify({ trust: persistedTrust }),
            status: "PENDING",
            requestedById: s.sub,
            relatedPunchId: created.id,
          },
        });
      }

      return created;
    });

    await recalculateAttendanceDay({ employeeId: employee.id, date: dayKey, timeZone: clock.timeZone });

    await logTenantEvent({
      companyId: employee.companyId,
      actorId: s.sub,
      actorEmail: s.email,
      action: d.type === "CLOCK_IN" ? "CLOCK_IN" : "CLOCK_OUT",
      entityType: "Punch",
      entityId: punch.id,
      reason: d.source === "KIOSK" ? "Kiosk clock" : "Mobile web clock",
      afterData: {
        insideGeofence,
        distanceMeters,
        status: punch.status,
        trustScore: trust.score,
        trustRisk: trust.riskLevel,
        trustDecision: trust.decision,
        trustPolicyVersion: trust.policyVersion,
        approvalCreated: punchStatus === "NEEDS_APPROVAL",
        atBranchId: punchBranchId,
        atOtherBranch: location?.atOtherBranch ?? false,
        dayType: rules.dayType,
        missionId,
      },
    });

    revalidatePath("/clock");
    revalidatePath("/today");
    revalidatePath("/live");
    revalidatePath("/approvals");
    revalidatePath("/dashboard");

    return {
      ok: true,
      punchId: punch.id,
      insideGeofence,
      distanceMeters,
      atOtherBranch: location?.atOtherBranch ?? false,
      restDayWork: rules.decision === "REST_DAY_WORK" || rules.decision === "HOLIDAY_WORK",
      onMission: !!missionId,
      suggestMission: !insideGeofence && !missionId,
      status: punch.status,
      type: d.type,
      trust: {
        score: trust.score,
        riskLevel: trust.riskLevel,
        decision: trust.decision,
        reasons: trust.reasons,
        policyVersion: trust.policyVersion,
      },
      approvalRequired: punchStatus === "NEEDS_APPROVAL",
    };
  } catch (e) {
    console.error("[actions] clockAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const KioskLookupSchema = z.object({
  branchId: z.string().min(1),
  code: z.string().min(1),
  pin: z.string().min(1),
  deviceIdentifier: z.string().min(1),
  deviceSecret: z.string().min(1),
});

export type KioskLookupResult =
  | {
      ok: true;
      employee: {
        id: string;
        fullName: string;
        employeeCode: string;
        jobTitle: string | null;
        branchName: string | null;
      };
      schedule: { policyName: string | null; expectedStart: Date | null; expectedEnd: Date | null } | null;
      lastPunch: { type: string; timestamp: Date } | null;
      nextAction: "CLOCK_IN" | "CLOCK_OUT";
      /** The company's zone, for showing shift times. */
      timeZone: string;
    }
  | { ok: false; error: string };

export async function kioskLookupAction(prev: any, formData: FormData): Promise<KioskLookupResult> {
  try {
    const s = await getSession();
    if (!s || s.kind !== "tenant" || !s.tenantId) return { ok: false, error: "Not authenticated" };
    const parsed = KioskLookupSchema.safeParse({
      branchId: formData.get("branchId"),
      code: formData.get("code") || undefined,
      pin: formData.get("pin") || undefined,
      deviceIdentifier: formData.get("deviceIdentifier") || undefined,
      deviceSecret: formData.get("deviceSecret") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;

    const branch = await db.branch.findFirst({ where: { id: d.branchId, companyId: s.tenantId } });
    if (!branch) return { ok: false, error: "Branch not found" };

    const auth = await verifyKioskCredentials({
      tenantId: s.tenantId,
      branchId: d.branchId,
      deviceIdentifier: d.deviceIdentifier,
      deviceSecret: d.deviceSecret,
      code: d.code,
      pin: d.pin,
    });
    if (!auth.ok) return { ok: false, error: auth.error };

    const employee = await db.employee.findUnique({
      where: { id: auth.employeeId },
      include: { branch: true, defaultShiftPolicy: true },
    });
    if (!employee) return { ok: false, error: "Employee not found. Check code/PIN." };

    const clock = await resolveClockContext({ companyId: s.tenantId, employeeId: employee.id });
    const nextAction = clock.onTheClock ? "CLOCK_OUT" as const : "CLOCK_IN" as const;
    const { schedule } = clock.forType(nextAction);
    const lastPunch = clock.lastPunch;
    return {
      ok: true,
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        employeeCode: employee.employeeCode,
        jobTitle: employee.jobTitle,
        branchName: employee.branch?.name ?? null,
      },
      schedule: schedule ? {
        policyName: schedule.shiftPolicy?.name ?? null,
        expectedStart: schedule.expectedStart,
        expectedEnd: schedule.expectedEnd,
      } : null,
      lastPunch: lastPunch ? { type: lastPunch.type, timestamp: lastPunch.timestamp } : null,
      nextAction,
      timeZone: clock.timeZone,
    };
  } catch (e) {
    console.error("[actions] kioskLookupAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}
