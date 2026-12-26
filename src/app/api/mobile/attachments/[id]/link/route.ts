/** GET — a 10-minute link to open a document (PDF) in the phone's own viewer, for someone allowed to see it. */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { canonicalAppUrl } from "@/lib/app-url";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { canViewAttachment } from "@/lib/files/attachment-access";
import { signedPrintToken } from "@/lib/print/signed-link";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const mobile = await requireMobileStaff(request);
  if (!mobile) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await params;
  const companyId = mobile.employee.companyId;
  const [user, file] = await Promise.all([
    db.user.findFirst({ where: { id: mobile.user.id, companyId }, select: { role: true } }),
    db.fileAttachment.findFirst({ where: { id, companyId }, select: { id: true, companyId: true, employeeId: true, uploadedById: true, purpose: true } }),
  ]);
  if (!user || !file || !(await canViewAttachment({ companyId, userId: mobile.user.id, role: user.role }, file))) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const base = canonicalAppUrl(request.nextUrl.origin);
  return NextResponse.json({ url: `${base}/api/mobile/attachments/${id}/open?t=${signedPrintToken("attachment", id)}` });
}
