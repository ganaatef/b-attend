/**
 * GET /api/coach/employee-summary?employeeId=...&from=...&to=...
 *
 * Returns the AI-generated coach summary for the employee.
 * Your own, or someone in your attendance.team.view scope.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { inScope } from "@/lib/mobile/manager";
import { getSession } from "@/lib/auth/session";
import { generateEmployeeCoachSnapshot, type DateRange } from "@/lib/ai/coach-engine";
import { canUseAiFeature } from "@/lib/ai/feature-gates";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || session.kind !== "tenant" || !session.tenantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const employeeId = url.searchParams.get("employeeId");
    if (!employeeId) return NextResponse.json({ error: "employeeId is required" }, { status: 400 });

    // Verify employee belongs to tenant
    const employee = await db.employee.findFirst({ where: { id: employeeId, companyId: session.tenantId } });
    if (!employee) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    const own = await db.user.findUnique({ where: { id: session.sub }, select: { employeeId: true } });
    if (own?.employeeId !== employeeId && employee.userId !== session.sub) {
      const scopes = await getPermissionAccessScopes({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "attendance.team.view" });
      if (!inScope(scopes, employee)) return NextResponse.json({ error: "Forbidden — this employee is not in your team" }, { status: 403 });
    }

    // Feature gate
    const gate = await canUseAiFeature(session.tenantId, "ai_coach");
    if (!gate.allowed) return NextResponse.json({ error: gate.reason }, { status: 403 });

    // Date range
    const today = new Date();
    const from = url.searchParams.get("from") ?? new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split("T")[0];
    const to = url.searchParams.get("to") ?? today.toISOString().split("T")[0];
    const range: DateRange = { start: new Date(from), end: new Date(to) };

    const result = await generateEmployeeCoachSnapshot(employeeId, range, { companyId: session.tenantId, userId: session.sub });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
