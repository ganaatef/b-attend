import { evaluatePermission } from "@/lib/auth/authorization";
import type { PermissionKey } from "@/lib/auth/permission-catalog";
import type { SessionTokenPayload } from "@/lib/auth/session";

export type ImportKind = "attendance" | "leave" | "advances";
const PERMISSION: Record<ImportKind, PermissionKey> = { attendance: "attendance.manage", leave: "leave.balances.manage", advances: "payroll.manage" };

/** The imports this login may do. A file can name anyone, so the permission must cover the whole company. */
export async function allowedImports(session: SessionTokenPayload | null): Promise<ImportKind[]> {
  if (!session?.tenantId || session.kind !== "tenant") return [];
  const kinds = Object.keys(PERMISSION) as ImportKind[];
  const checks = await Promise.all(kinds.map((kind) => evaluatePermission({ companyId: session.tenantId!, userId: session.sub, legacyRole: session.role, permission: PERMISSION[kind], scope: {} })));
  return kinds.filter((_, i) => checks[i].allowed);
}
