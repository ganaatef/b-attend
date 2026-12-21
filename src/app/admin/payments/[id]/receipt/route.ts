/** GET — the transfer receipt a customer uploaded, for the platform billing team. */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";

const BILLING_ROLES = new Set(["SUPER_ADMIN", "BILLING_ADMIN"]);

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "platform" || !BILLING_ROLES.has(session.role)) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const payment = await db.payment.findUnique({
    where: { id: (await params).id },
    select: { attachment: { select: { data: true, mimeType: true, fileName: true } } },
  });
  const file = payment?.attachment;
  if (!file) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return new NextResponse(Buffer.from(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
