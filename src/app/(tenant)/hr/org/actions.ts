"use server";

/** Company structure: direct managers and ready-made structures. departments.manage only. */
import { getLocale } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { setDirectManager, type SetManagerError } from "@/lib/org/reporting";
import { applyStructure } from "@/lib/org/structures";

export type OrgResult = { ok: true; added?: { divisions: number; departments: number; titles: number } } | { ok: false; error: SetManagerError | "FORBIDDEN" };

async function editor() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return null;
  const decision = await evaluatePermission({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "departments.manage" });
  return decision.allowed ? { companyId: session.tenantId, actorId: session.sub, actorEmail: session.email } : null;
}

export async function setDirectManagerAction(employeeIds: string[], managerId: string | null): Promise<OrgResult> {
  const who = await editor();
  if (!who) return { ok: false, error: "FORBIDDEN" };
  if (!Array.isArray(employeeIds) || employeeIds.length > 5000 || employeeIds.some((id) => typeof id !== "string") || (managerId !== null && typeof managerId !== "string")) return { ok: false, error: "NOT_FOUND" };
  const result = await setDirectManager(who.companyId, employeeIds, managerId);
  if (!result.ok) return result;
  await logTenantEvent({ ...who, action: "DIRECT_MANAGER_SET", entityType: "Employee", entityId: managerId ?? employeeIds[0], beforeData: result.before, afterData: { managerId, employeeIds } });
  revalidatePath("/hr/org");
  return { ok: true };
}

export async function applyStructureAction(key: string): Promise<OrgResult> {
  const who = await editor();
  if (!who) return { ok: false, error: "FORBIDDEN" };
  const added = await applyStructure(who.companyId, String(key), (await getLocale()) === "en" ? "en" : "ar");
  if (!added) return { ok: false, error: "NOT_FOUND" };
  await logTenantEvent({ ...who, action: "STRUCTURE_APPLIED", entityType: "Tenant", entityId: who.companyId, afterData: { key, ...added } });
  for (const path of ["/hr/org", "/hr/divisions", "/hr/departments", "/hr/job-titles", "/departments"]) revalidatePath(path);
  return { ok: true, added };
}
