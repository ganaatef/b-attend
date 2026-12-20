/**
 * The work rules that decide whether and where a self-service punch is
 * recorded (shared by the web clock and the B-Attend Staff mobile API):
 * - the day type (working day, weekly day off, public holiday),
 * - whether a punch without a schedule is allowed (rest-day / holiday work),
 * - which branch the punch is checked against (own branch, or the nearest
 *   company branch for managers and "clock at any branch" employees),
 * - the employee's approved mission (مأمورية) covering the day, if any.
 */

import { db } from "@/lib/db";
import { ymdFromDayKey } from "@/lib/time/tenant-time";
import { loadHolidayYmds } from "./holidays";
import { clocksAtAnyBranch, locatePunch, type BranchGeo, type PunchLocation } from "./branch-geofence";
import { findApprovedMission } from "./missions";
import { decideUnscheduledPunch, effectiveDayType, type DayType, type NoScheduleDecision } from "./work-rules";

export interface PunchRulesEmployee {
  id: string;
  companyId: string;
  branchId: string | null;
  departmentId: string | null;
  weeklyDaysOff: string | null;
  canClockAtAnyBranch: boolean;
  defaultShiftPolicy: { weekendDays: string; allowNoScheduleClockIn: boolean } | null;
  branch: BranchGeo | null;
}

export interface PunchRules {
  dayType: DayType;
  decision: NoScheduleDecision;
  anyBranch: boolean;
  /** Null when no coordinates were given (e.g. kiosk). */
  location: PunchLocation | null;
  /** The APPROVED mission covering the attendance day, if any. */
  missionId: string | null;
}

export async function resolvePunchRules(input: {
  employee: PunchRulesEmployee;
  /** Role of the employee's own login (managers clock at any branch). */
  userRole: string | null;
  /** Attendance day the punch attaches to. */
  dayKey: Date;
  hasSchedule: boolean;
  /** CompanySettings.allowNoScheduleClockIn. */
  companyAllowsNoSchedule: boolean;
  latitude: number | null;
  longitude: number | null;
}): Promise<PunchRules> {
  const { employee } = input;
  const ymd = ymdFromDayKey(input.dayKey);
  const anyBranch = clocksAtAnyBranch(employee.canClockAtAnyBranch, input.userRole);

  const [holidayYmds, department, companyBranches, mission] = await Promise.all([
    loadHolidayYmds(employee.companyId, ymd, ymd),
    employee.departmentId
      ? db.department.findFirst({ where: { id: employee.departmentId, companyId: employee.companyId }, select: { allowClockOnDaysOff: true } })
      : Promise.resolve(null),
    anyBranch && input.latitude != null && input.longitude != null
      ? db.branch.findMany({
          where: { companyId: employee.companyId, deletedAt: null, status: "ACTIVE" },
          select: { id: true, latitude: true, longitude: true, geofenceRadius: true },
        })
      : Promise.resolve([] as BranchGeo[]),
    findApprovedMission(employee.companyId, employee.id, input.dayKey),
  ]);

  const dayType = effectiveDayType({
    ymd,
    hasSchedule: input.hasSchedule,
    employee,
    policy: employee.defaultShiftPolicy,
    holidayYmds,
  });
  const decision = decideUnscheduledPunch({
    hasSchedule: input.hasSchedule,
    dayType,
    // Employees without a department follow the default (allowed).
    allowClockOnDaysOff: department?.allowClockOnDaysOff ?? true,
    allowNoScheduleClockIn: !!employee.defaultShiftPolicy?.allowNoScheduleClockIn || input.companyAllowsNoSchedule,
  });

  const location = input.latitude != null && input.longitude != null
    ? locatePunch({ latitude: input.latitude, longitude: input.longitude, ownBranch: employee.branch, companyBranches, anyBranch })
    : null;

  return { dayType, decision, anyBranch, location, missionId: mission?.id ?? null };
}
