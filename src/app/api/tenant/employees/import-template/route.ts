/** GET /api/tenant/employees/import-template — Excel template for importing employees. */
import { NextResponse } from "next/server";
import { getLocale } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasEmployeeCreationScope } from "@/lib/auth/employee-directory-scope";
import { buildImportTemplate } from "@/lib/employees/import";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  // Any create scope is enough to get the template; each row is checked on upload.
  const scopes = await getPermissionAccessScopes({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "employees.create" });
  if (!hasEmployeeCreationScope(scopes)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const locale = (await getLocale()) === "en" ? "en" : "ar";
  const file = await buildImportTemplate(session.tenantId, locale);
  const name = locale === "ar" ? "قالب-استيراد-الموظفين.xlsx" : "employee-import-template.xlsx";
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
