/** GET ?t= — the document behind a signed link from ../link (no session: the phone's viewer opens it). */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { streamAttachment } from "@/lib/files/serve-attachment";
import { verifyPrintToken } from "@/lib/print/signed-link";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!verifyPrintToken("attachment", id, request.nextUrl.searchParams.get("t"))) return NextResponse.json({ error: "LINK_EXPIRED" }, { status: 403 });
  if (!(await db.fileAttachment.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return streamAttachment(request, id);
}
