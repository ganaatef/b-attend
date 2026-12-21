import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { serveAttachment } from "@/lib/files/serve-attachment";

export const dynamic = "force-dynamic";

/** Staff-app (bearer token) access to an uploaded document. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const mobile = await requireMobileEmployee(request);
  const user = mobile
    ? await db.user.findFirst({ where: { id: mobile.user.id, companyId: mobile.employee.companyId }, select: { role: true } })
    : null;
  const viewer = mobile && user ? { companyId: mobile.employee.companyId, userId: mobile.user.id, role: user.role } : null;
  return serveAttachment(request, viewer, (await params).id);
}
