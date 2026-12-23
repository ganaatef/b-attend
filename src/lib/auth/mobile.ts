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

/** Every login of a company. Clocking in still needs an employee record (requireMobileEmployee). */
export const STAFF_APP_ROLES = ["EMPLOYEE", "BRANCH_MANAGER", "HR_ADMIN", "COMPANY_OWNER"] as const;

export function isStaffAppRole(role: string | null | undefined): boolean {
  return (STAFF_APP_ROLES as readonly string[]).includes(role ?? "");
}

/**
 * Stands in for the employee of a login that has none (an owner or HR login
 * that is not on the staff list). The empty id matches no record.
 */
function noEmployee(companyId: string): MobileEmployeeContext["employee"] {
  return { id: "", companyId, fullName: "", arabicName: null, jobTitle: null, branchId: null, departmentId: null, weeklyDaysOff: null, canClockAtAnyBranch: false, branch: null, defaultShiftPolicy: null };
}

/**
 * Resolves a native token to an active login of an operational company: its
 * employee, or a stand-in with an empty id for owner/HR logins without one.
 * For the manager screens, tasks, updates and the account page only.
 */
export async function requireMobileStaff(request: NextRequest): Promise<MobileEmployeeContext | null> {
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

  if (!operational || !user) return null;
  if (sessionPredatesPasswordChange(session.iat, user.lastPasswordChangeAt)) return null;
  if (session.phoneBindingVersion && (!user.mobileLoginPhone || user.mobilePhoneBoundAt?.toISOString() !== session.phoneBindingVersion)) return null;
  // A linked employee must still work here; leaving the company ends the app too.
  if (user.employeeId && (!user.employee || user.employee.status !== "ACTIVE" || user.employee.deletedAt)) return null;

  return {
    user: { id: user.id, email: user.email, name: user.name, companyId: user.companyId, role: user.role },
    employee: user.employee ?? noEmployee(user.companyId),
  };
}

/** Same, for screens about the person's own work: only logins with an employee record. */
export async function requireMobileEmployee(request: NextRequest): Promise<MobileEmployeeContext | null> {
  const context = await requireMobileStaff(request);
  return context?.employee.id ? context : null;
}
