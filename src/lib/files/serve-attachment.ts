import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { canViewAttachment, type AttachmentViewer } from "./attachment-access";

/** Streams an uploaded document to a viewer allowed to see it (404 otherwise). */
export async function serveAttachment(request: NextRequest, viewer: AttachmentViewer | null, id: string) {
  if (!viewer) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const meta = await db.fileAttachment.findFirst({
    where: { id, companyId: viewer.companyId },
    select: { id: true, companyId: true, employeeId: true, uploadedById: true, purpose: true },
  });
  if (!meta || !(await canViewAttachment(viewer, meta))) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return streamAttachment(request, id);
}

/** The file itself; callers have already checked who is asking. */
export async function streamAttachment(request: NextRequest, id: string) {
  const file = await db.fileAttachment.findUniqueOrThrow({ where: { id }, select: { data: true, mimeType: true, fileName: true } });
  const download = request.nextUrl.searchParams.get("download") === "1";
  return new NextResponse(Buffer.from(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // A stored file never runs script, even if opened directly.
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
