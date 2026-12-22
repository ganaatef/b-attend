"use server";

/** Directorates: create, edit (manager, branches, departments), members, delete. departments.manage only. */
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { createDivision, deleteDivision, setDivisionMembers, updateDivision, type DivisionError } from "@/lib/org/divisions";

export type DivisionFormState = { ok: boolean; error?: DivisionError | "FORBIDDEN"; detail?: string; message?: string } | null;

async function manager() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return null;
  const decision = await evaluatePermission({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "departments.manage" });
  return decision.allowed ? { companyId: session.tenantId, userId: session.sub, email: session.email } : null;
}

function refresh() {
  revalidatePath("/hr/divisions");
  revalidatePath("/tasks");
}

export async function createDivisionAction(_prev: DivisionFormState, formData: FormData): Promise<DivisionFormState> {
  const who = await manager();
  if (!who) return { ok: false, error: "FORBIDDEN" };
  const result = await createDivision(who.companyId, { name: formData.get("name"), code: formData.get("code"), description: formData.get("description") });
  if (!result.ok) return { ok: false, error: result.error };
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "DIVISION_CREATED", entityType: "Division", entityId: result.id });
  refresh();
  return { ok: true };
}

export async function updateDivisionAction(divisionId: string, _prev: DivisionFormState, formData: FormData): Promise<DivisionFormState> {
  const who = await manager();
  if (!who) return { ok: false, error: "FORBIDDEN" };
  const result = await updateDivision(who.companyId, divisionId, {
    name: formData.get("name"),
    code: formData.get("code"),
    description: formData.get("description"),
    managerUserId: formData.get("managerUserId") ?? "",
    branchIds: formData.getAll("branchIds").map(String),
    departmentIds: formData.getAll("departmentIds").map(String),
    active: formData.get("active") === "on",
  });
  if (!result.ok) return { ok: false, error: result.error };
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "DIVISION_UPDATED", entityType: "Division", entityId: divisionId, beforeData: result.before, afterData: result.after });
  refresh();
  return { ok: true };
}

export async function setDivisionMembersAction(divisionId: string, add: string[], remove: string[]): Promise<DivisionFormState> {
  const who = await manager();
  if (!who) return { ok: false, error: "FORBIDDEN" };
  const result = await setDivisionMembers(who.companyId, divisionId, add, remove);
  if (!result.ok) return { ok: false, error: result.error, detail: result.detail };
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "DIVISION_MEMBERS_UPDATED", entityType: "Division", entityId: divisionId, afterData: { add, remove } });
  refresh();
  return { ok: true };
}

export async function deleteDivisionAction(divisionId: string): Promise<DivisionFormState> {
  const who = await manager();
  if (!who) return { ok: false, error: "FORBIDDEN" };
  const result = await deleteDivision(who.companyId, divisionId);
  if (!result.ok) return { ok: false, error: result.error };
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: result.deactivated ? "DIVISION_UPDATED" : "DIVISION_DELETED", entityType: "Division", entityId: divisionId, reason: result.deactivated ? "Deactivated (has employees or departments)" : undefined });
  refresh();
  return { ok: true, message: result.deactivated ? "deactivated" : "deleted" };
}
