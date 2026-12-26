/** GET — a 10-minute link to print or save the employee's own payslip as PDF in the phone's browser. */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { canonicalAppUrl } from "@/lib/app-url";
import { loadPayslip, releasedToEmployee } from "@/lib/print/payslip";
import { signedPrintToken } from "@/lib/print/signed-link";

export async function GET(request: NextRequest, { params }: { params: Promise<{ lineId: string }> }) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { lineId } = await params;
  const slip = await loadPayslip(lineId);
  if (!slip || slip.companyId !== context.employee.companyId || slip.employeeId !== context.employee.id || !releasedToEmployee(slip)) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const lang = request.nextUrl.searchParams.get("lang") === "en" ? "en" : "ar";
  const base = canonicalAppUrl(request.nextUrl.origin);
  return NextResponse.json({ url: `${base}/print/s/payslip/${lineId}?t=${signedPrintToken("payslip", lineId)}&lang=${lang}` });
}
