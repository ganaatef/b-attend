/**
 * B-Attend Staff: cancel one of my missions.
 * DELETE — a PENDING mission, or an APPROVED one that has not started yet.
 * Errors: 401 UNAUTHORIZED, 404 NOT_FOUND, 409 NOT_CANCELLABLE.
 */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { canCancelMission } from "@/lib/attendance/mission-rules";
import { serializeMission } from "@/lib/attendance/missions";
import { tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await params;
  const { companyId, id: employeeId } = context.employee;
  const mission = await db.missionRequest.findFirst({ where: { id, companyId, employeeId } });
  if (!mission) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const todayYmd = tenantYmd(new Date(), await getCompanyTimeZone(companyId));
  if (!canCancelMission({ status: mission.status, startYmd: ymdFromDayKey(mission.date) }, todayYmd)) {
    return NextResponse.json({ error: "NOT_CANCELLABLE" }, { status: 409 });
  }
  const updated = await db.missionRequest.updateMany({ where: { id, status: mission.status }, data: { status: "CANCELLED" } });
  if (updated.count !== 1) return NextResponse.json({ error: "NOT_CANCELLABLE" }, { status: 409 });
  await db.auditLog.create({
    data: {
      companyId,
      actorId: context.user.id,
      actorEmail: context.user.email,
      action: "MISSION_CANCELLED",
      entityType: "MissionRequest",
      entityId: id,
      reason: "B-Attend Staff mobile app",
      beforeData: JSON.stringify({ status: mission.status }),
    },
  });
  return NextResponse.json({ mission: serializeMission({ ...mission, status: "CANCELLED" }) });
}
