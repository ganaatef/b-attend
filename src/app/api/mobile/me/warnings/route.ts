import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hrFeatureBlocked } from "@/lib/mobile/self-service";

/** The employee's own warnings (open, acknowledged and resolved; not cancelled). */
export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const blocked = await hrFeatureBlocked(context.employee.companyId, "hr_core");
  if (blocked) return blocked;

  const warnings = await db.employeeWarning.findMany({
    where: {
      companyId: context.employee.companyId,
      employeeId: context.employee.id,
      status: { in: ["OPEN", "ACKNOWLEDGED", "RESOLVED"] },
    },
    orderBy: { date: "desc" },
    take: 100,
    select: {
      id: true,
      type: true,
      severity: true,
      date: true,
      reason: true,
      actionTaken: true,
      status: true,
      acknowledgedByEmployee: true,
      acknowledgedAt: true,
    },
  });
  return NextResponse.json({ warnings });
}
