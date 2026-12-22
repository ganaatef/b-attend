import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireActiveSubscription } from "./tenant";
import { sessionPredatesPasswordChange, verifyMobileSessionToken } from "./session";

export type MobileEmployeeContext = {
  user: { id: string; email: string; name: string; companyId: string; role: string };
  employee: {
    id: string;
    companyId: string;
    fullName: string;
    arabicName: string | null;
    jobTitle: string | null;
    branchId: string | null;
    departmentId: string | null;
    weeklyDaysOff: string | null;
    canClockAtAnyBranch: boolean;
    branch: { id: string; name: string; latitude: number | null; longitude: number | null; geofenceRadius: number } | null;
    defaultShiftPolicy: { id: string; allowsMobileClockIn: boolean; allowNoScheduleClockIn: boolean; weekendDays: string } | null;
  };
};

function getBearerToken(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : null;
}

/**
 * Logins that may use the staff app: employee logins, and legacy branch-manager
 * logins that are linked to their own employee record (they clock in like any
 * employee and see the manager screens for the branches they manage).
 */
export const STAFF_APP_ROLES = ["EMPLOYEE", "BRANCH_MANAGER"] as const;

export function isStaffAppRole(role: string | null | undefined): boolean {
  return (STAFF_APP_ROLES as readonly string[]).includes(role ?? "");
}

/** Resolves a native token to an active employee belonging to an operational tenant. */
export async function requireMobileEmployee(request: NextRequest): Promise<MobileEmployeeContext | null> {
  const token = getBearerToken(request);
  if (!token) return null;

  const session = await verifyMobileSessionToken(token);
  if (!session || session.kind !== "tenant" || !isStaffAppRole(session.role) || !session.tenantId) return null;

  const [user, operational] = await Promise.all([
    db.user.findFirst({
      where: {
        id: session.sub,
        companyId: session.tenantId,
        role: session.role as (typeof STAFF_APP_ROLES)[number],
        status: "ACTIVE",
        forcePasswordChange: false,
        deletedAt: null,
        employeeId: { not: null },
      },
      include: {
        employee: {
          include: {
            branch: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadius: true } },
            defaultShiftPolicy: { select: { id: true, allowsMobileClockIn: true, allowNoScheduleClockIn: true, weekendDays: true } },
          },
        },
      },
    }),
    requireActiveSubscription(session.tenantId),
  ]);

  if (user && sessionPredatesPasswordChange(session.iat, user.lastPasswordChangeAt)) return null;
  if (session.phoneBindingVersion && (!user?.mobileLoginPhone || user.mobilePhoneBoundAt?.toISOString() !== session.phoneBindingVersion)) return null;
  if (!operational || !user?.employee || user.employee.status !== "ACTIVE" || user.employee.deletedAt) return null;

  return {
    user: { id: user.id, email: user.email, name: user.name, companyId: user.companyId, role: user.role },
    employee: user.employee,
  };
}
