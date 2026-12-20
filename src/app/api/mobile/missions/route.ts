/**
 * B-Attend Staff: missions (مأمورية, off-site work).
 *
 * GET  — the employee's missions (newest first) and whether one is APPROVED
 *        for today.
 * POST — ask for a mission: { date?: "YYYY-MM-DD" (default today),
 *        endDate?: "YYYY-MM-DD", reason: string, location?: string }.
 *        The app can offer this right after a clock answer that carries
 *        code "OUTSIDE_WORK_AREA" / suggestedAction "REQUEST_MISSION".
 *        A manager approves it on the web; after that, punches outside the
 *        geofence on those days are accepted (a mocked location never is).
 *
 * Errors: 401 UNAUTHORIZED, 400 INVALID_REQUEST, 422 INVALID_DATE |
 * END_BEFORE_START | MISSION_TOO_LONG | MISSION_TOO_OLD | MISSION_TOO_FAR_AHEAD,
 * 409 OVERLAPPING_MISSION.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { createMissionRequest, findApprovedMission, serializeMission } from "@/lib/attendance/missions";
import { tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

const CreateMissionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().trim().min(3).max(500),
  location: z.string().trim().max(200).optional(),
}).strict();

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { companyId, id: employeeId } = context.employee;
  const today = tenantToday(await getCompanyTimeZone(companyId));
  const [missions, approvedToday] = await Promise.all([
    db.missionRequest.findMany({ where: { companyId, employeeId }, orderBy: { date: "desc" }, take: 30 }),
    findApprovedMission(companyId, employeeId, today.key),
  ]);
  return NextResponse.json({
    today: today.ymd,
    approvedMissionToday: approvedToday?.id ?? null,
    missions: missions.map(serializeMission),
  });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = CreateMissionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { companyId, id: employeeId } = context.employee;
  const today = tenantToday(await getCompanyTimeZone(companyId));

  const result = await createMissionRequest({
    companyId,
    employeeId,
    startYmd: parsed.data.date ?? today.ymd,
    endYmd: parsed.data.endDate,
    reason: parsed.data.reason,
    location: parsed.data.location,
    requestedById: context.user.id,
    todayYmd: today.ymd,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.code }, { status: result.code === "OVERLAPPING_MISSION" ? 409 : 422 });
  }
  await db.auditLog.create({
    data: {
      companyId,
      actorId: context.user.id,
      actorEmail: context.user.email,
      action: "MISSION_REQUESTED",
      entityType: "MissionRequest",
      entityId: result.mission.id,
      reason: "B-Attend Staff mobile app",
      afterData: JSON.stringify({ employeeId, date: parsed.data.date ?? today.ymd, endDate: parsed.data.endDate ?? null }),
    },
  });
  return NextResponse.json({ mission: serializeMission(result.mission) }, { status: 201 });
}
