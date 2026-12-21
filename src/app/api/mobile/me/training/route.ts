import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hrFeatureBlocked } from "@/lib/mobile/self-service";

/** Courses assigned to the employee. */
export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const blocked = await hrFeatureBlocked(context.employee.companyId, "hr_training");
  if (blocked) return blocked;

  const assignments = await db.trainingAssignment.findMany({
    where: { companyId: context.employee.companyId, employeeId: context.employee.id, status: { not: "CANCELLED" } },
    orderBy: [{ completedAt: { sort: "desc", nulls: "first" } }, { dueDate: "asc" }],
    take: 100,
    select: {
      id: true,
      status: true,
      assignedAt: true,
      dueDate: true,
      completedAt: true,
      score: true,
      course: { select: { title: true, description: true, category: true } },
    },
  });
  return NextResponse.json({
    training: assignments.map(({ course, ...assignment }) => ({
      ...assignment,
      title: course.title,
      description: course.description,
      category: course.category,
    })),
  });
}
