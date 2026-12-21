import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hrFeatureBlocked } from "@/lib/mobile/self-service";

/** Company items in the employee's custody (uniform, device, keys…), current first. */
export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const blocked = await hrFeatureBlocked(context.employee.companyId, "hr_assets");
  if (blocked) return blocked;

  const assignments = await db.assetAssignment.findMany({
    where: { companyId: context.employee.companyId, employeeId: context.employee.id },
    orderBy: [{ returnedAt: { sort: "desc", nulls: "first" } }, { assignedAt: "desc" }],
    take: 100,
    select: {
      id: true,
      status: true,
      assignedAt: true,
      returnedAt: true,
      conditionOnAssign: true,
      asset: { select: { name: true, type: true, code: true } },
    },
  });
  return NextResponse.json({
    assets: assignments.map(({ asset, ...assignment }) => ({
      ...assignment,
      name: asset.name,
      type: asset.type,
      code: asset.code,
    })),
  });
}
