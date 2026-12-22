/** GET /api/mobile/manager/closing?month=YYYY-MM&branchId= — team members with issues to settle this month. */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { managerActor, managerScopes, hasTeam, scopeWhere } from "@/lib/mobile/manager";
import { closingList, parseMonth } from "@/lib/mobile/closing";
import { payrollMonthOf, payrollPeriod, periodYmd } from "@/lib/hr/payroll-period";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scopes = await managerScopes(actor);
  if (!hasTeam(scopes.overtime)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const { year, month } = await parseMonth(request.nextUrl.searchParams.get("month"), actor.companyId);
  const branchId = request.nextUrl.searchParams.get("branchId");
  const scope = scopes.overtime;
  const branches = await db.branch.findMany({
    where: { companyId: actor.companyId, deletedAt: null, status: "ACTIVE", ...(scope.tenant ? {} : { OR: [{ id: { in: scope.branchIds } }, { employees: { some: scopeWhere(scope) } }] }) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const rows = await closingList(actor, scopes, year, month, branchId && branches.some((b) => b.id === branchId) ? branchId : null);
  const current = await payrollMonthOf(actor.companyId);
  return NextResponse.json({ period: periodYmd(await payrollPeriod(actor.companyId, year, month)), current: `${current.year}-${String(current.month).padStart(2, "0")}`, month: `${year}-${String(month).padStart(2, "0")}`, branches, employees: rows });
}
