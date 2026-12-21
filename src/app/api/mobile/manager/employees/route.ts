/**
 * B-Attend Staff (managers): employees in my scope (employees.view).
 * GET ?q= — name, Arabic name, code or job title contains q.
 */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hasTeam, managerActor, managerScopes, scopeWhere } from "@/lib/mobile/manager";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scope = (await managerScopes(actor)).employees;
  if (!hasTeam(scope)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  const employees = await db.employee.findMany({
    where: {
      companyId: actor.companyId,
      deletedAt: null,
      ...scopeWhere(scope),
      ...(q ? { AND: [{ OR: [{ fullName: { contains: q, mode: "insensitive" as const } }, { arabicName: { contains: q } }, { employeeCode: { contains: q, mode: "insensitive" as const } }, { jobTitle: { contains: q, mode: "insensitive" as const } }] }] } : {}),
    },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, status: true, branch: { select: { name: true } } },
    orderBy: { fullName: "asc" },
    take: 200,
  });
  return NextResponse.json({
    employees: employees.map((e) => ({ id: e.id, name: e.fullName, arabicName: e.arabicName, code: e.employeeCode, jobTitle: e.jobTitle, status: e.status, branch: e.branch?.name ?? null })),
  });
}
