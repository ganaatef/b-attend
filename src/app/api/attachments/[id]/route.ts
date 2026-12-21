import type { NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { serveAttachment } from "@/lib/files/serve-attachment";

export const dynamic = "force-dynamic";

/** Web (cookie session) access to an uploaded document. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  const viewer = session?.kind === "tenant" && session.tenantId ? { companyId: session.tenantId, userId: session.sub, role: session.role } : null;
  return serveAttachment(request, viewer, (await params).id);
}
