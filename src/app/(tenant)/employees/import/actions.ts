"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { commitEmployeeImport, previewEmployeeImport, type ImportPreview } from "@/lib/employees/import";

async function importer() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) return null;
  const canCreate = async (branchId: string, departmentId: string | null) =>
    (await evaluatePermission({ companyId: s.tenantId!, userId: s.sub, legacyRole: s.role, permission: "employees.create", scope: { branchId, departmentId } })).allowed;
  const canPay = s.role !== "BRANCH_MANAGER" && (await evaluatePermission({ companyId: s.tenantId, userId: s.sub, legacyRole: s.role, permission: "payroll.manage", scope: {} })).allowed;
  return { s, canCreate, canPay };
}

async function fileBytes(formData: FormData) {
  const file = formData.get("file");
  if (!file || typeof file === "string" || file.size === 0) return null;
  return new Uint8Array(await file.arrayBuffer());
}

/** Reads the uploaded sheet and checks every row. Saves nothing. */
export async function previewImportAction(formData: FormData): Promise<ImportPreview | { ok: false; fileError: "UNAUTHORIZED" | "FILE_MISSING" }> {
  const ctx = await importer();
  if (!ctx) return { ok: false, fileError: "UNAUTHORIZED" };
  const bytes = await fileBytes(formData);
  if (!bytes) return { ok: false, fileError: "FILE_MISSING" };
  return previewEmployeeImport(ctx.s.tenantId!, bytes, ctx.canCreate, ctx.canPay);
}

/**
 * Saves the sheet. The file is checked again here (the browser's preview is
 * never trusted) and saved only when every row is valid.
 */
export async function commitImportAction(formData: FormData): Promise<{ ok: true; ids: string[] } | { ok: false; error: string; preview?: ImportPreview }> {
  const ctx = await importer();
  if (!ctx) return { ok: false, error: "UNAUTHORIZED" };
  const bytes = await fileBytes(formData);
  if (!bytes) return { ok: false, error: "FILE_MISSING" };
  const companyId = ctx.s.tenantId!;
  const preview = await previewEmployeeImport(companyId, bytes, ctx.canCreate, ctx.canPay);
  if (!preview.ok) return { ok: false, error: preview.fileError ?? "ROWS_INVALID", preview };
  const result = await commitEmployeeImport(companyId, preview.rows);
  if (!result.ok) return { ok: false, error: result.code };
  await logTenantEvent({
    companyId, actorId: ctx.s.sub, actorEmail: ctx.s.email, action: "EMPLOYEE_CREATED", entityType: "Employee",
    entityId: result.ids[0], reason: `Imported ${result.ids.length} employees from Excel`, afterData: { count: result.ids.length, ids: result.ids },
  });
  revalidatePath("/employees");
  revalidatePath("/onboarding");
  revalidatePath("/departments");
  revalidatePath("/hr/payroll-profiles");
  return { ok: true, ids: result.ids };
}
