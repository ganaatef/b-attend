/** GET — the company's penalty policy as Excel (?template=1: the suggested starting policy). */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { SUGGESTED_POLICY, policyWorkbook } from "@/lib/hr/penalty-policy";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const allowed = await evaluatePermission({ companyId: s.tenantId, userId: s.sub, legacyRole: s.role, permission: "payroll.manage" });
  if (!allowed.allowed) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const own = await db.penaltyPolicyItem.findMany({ where: { companyId: s.tenantId }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });
  const template = request.nextUrl.searchParams.get("template") === "1" || own.length === 0;
  const file = await policyWorkbook(template ? SUGGESTED_POLICY : own);
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent("لائحة الجزاءات.xlsx")}`,
      "Cache-Control": "no-store",
    },
  });
}
