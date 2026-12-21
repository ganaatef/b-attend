import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { logTenantEvent } from "@/lib/auth/audit";
import { hrFeatureBlocked } from "@/lib/mobile/self-service";

/** The employee confirms they have read a warning (same as the web's "Acknowledge"). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const blocked = await hrFeatureBlocked(context.employee.companyId, "hr_core");
  if (blocked) return blocked;
  const { id } = await params;
  if (!id || id.length > 64) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const updated = await db.employeeWarning.updateMany({
    where: {
      id,
      companyId: context.employee.companyId,
      employeeId: context.employee.id,
      acknowledgedByEmployee: false,
      status: { in: ["OPEN", "ACKNOWLEDGED"] },
    },
    data: { acknowledgedByEmployee: true, acknowledgedAt: new Date() },
  });
  if (!updated.count) {
    const exists = await db.employeeWarning.findFirst({
      where: { id, companyId: context.employee.companyId, employeeId: context.employee.id },
      select: { id: true },
    });
    return NextResponse.json({ error: exists ? "ALREADY_ACKNOWLEDGED" : "NOT_FOUND" }, { status: exists ? 409 : 404 });
  }
  await logTenantEvent({
    companyId: context.employee.companyId,
    actorId: context.user.id,
    actorEmail: context.user.email,
    action: "WARNING_ACKNOWLEDGED",
    entityType: "EmployeeWarning",
    entityId: id,
  });
  return NextResponse.json({ ok: true });
}
