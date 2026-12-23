/** GET /api/tenant/import-template/attendance|leave|advances — the Excel template for /hr/import. */
import { NextResponse } from "next/server";
import { getLocale } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { allowedImports } from "@/lib/imports/access";
import { attendanceTemplate } from "@/lib/imports/attendance";
import { balancesTemplate } from "@/lib/imports/opening-balances";

export const dynamic = "force-dynamic";
const NAMES = { attendance: ["قالب-الحضور", "attendance"], leave: ["قالب-أرصدة-الإجازات", "leave-balances"], advances: ["قالب-السلف", "advances"] };

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const session = await getSession();
  const { kind } = await params;
  const match = (await allowedImports(session)).find((k) => k === kind);
  if (!session || !match) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const locale = (await getLocale()) === "en" ? "en" : "ar";
  const file = match === "attendance" ? await attendanceTemplate(locale) : await balancesTemplate(session.tenantId!, match, locale);
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${NAMES[match][locale === "ar" ? 0 : 1]}.xlsx`)}`,
      "Cache-Control": "no-store",
    },
  });
}
