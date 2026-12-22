"use server";

/** Penalty policy (edit, upload, sign) and HR's decisions on penalty cases. */
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { ATTACHMENT_PURPOSE, prepareUpload } from "@/lib/files/attachments";
import { createPenaltyCase, decidePenaltyCase, deductPenaltyInRun } from "@/lib/hr/penalty-cases";
import { MAX_POLICY_ITEMS, SUGGESTED_POLICY, parsePenaltyCell, parsePolicyWorkbook, validatePolicyItem, type PolicyItemInput } from "@/lib/hr/penalty-policy";

export type PenaltyState = { ok: boolean; code?: string; row?: number; count?: number; amount?: number } | null;

async function hr() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) return null;
  const allowed = await evaluatePermission({ companyId: s.tenantId, userId: s.sub, legacyRole: s.role, permission: "payroll.manage" });
  return allowed.allowed ? { companyId: s.tenantId, userId: s.sub, role: s.role, email: s.email } : null;
}
type Hr = NonNullable<Awaited<ReturnType<typeof hr>>>;

function done() {
  revalidatePath("/hr/penalties");
}

/** Replaces the list. Items keep their identity by title, so past cases still count as repeats. */
async function replacePolicy(who: Hr, items: PolicyItemInput[], source: string) {
  await db.$transaction([
    db.penaltyPolicyItem.deleteMany({ where: { companyId: who.companyId, title: { notIn: items.map((i) => i.title) } } }),
    ...items.map((item, sortOrder) => db.penaltyPolicyItem.upsert({
      where: { companyId_title: { companyId: who.companyId, title: item.title } },
      create: { companyId: who.companyId, ...item, sortOrder },
      update: { category: item.category, steps: item.steps, sortOrder },
    })),
  ]);
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "PENALTY_POLICY_REPLACED", entityType: "PenaltyPolicyItem", reason: source, afterData: { count: items.length } });
  done();
}

export async function addSuggestedPolicyAction(): Promise<void> {
  const who = await hr();
  if (!who || (await db.penaltyPolicyItem.count({ where: { companyId: who.companyId } })) > 0) return;
  await replacePolicy(who, SUGGESTED_POLICY, "Suggested policy");
}

export async function uploadPolicySheetAction(_prev: PenaltyState, formData: FormData): Promise<PenaltyState> {
  const who = await hr();
  if (!who) return { ok: false, code: "FORBIDDEN" };
  const file = formData.get("sheet");
  if (!(file instanceof File) || file.size === 0) return { ok: false, code: "FILE_MISSING" };
  if (file.size > 2_000_000) return { ok: false, code: "FILE_TOO_LARGE" };
  const parsed = await parsePolicyWorkbook(await file.arrayBuffer());
  if (!parsed) return { ok: false, code: "FILE_UNREADABLE" };
  // All or nothing: a half-read policy would be worse than the old one.
  if (parsed.errors.length > 0) return { ok: false, code: parsed.errors[0].code, row: parsed.errors[0].row };
  if (parsed.items.length === 0) return { ok: false, code: "SHEET_EMPTY" };
  await replacePolicy(who, parsed.items, "Excel upload");
  return { ok: true, code: "POLICY_SAVED", count: parsed.items.length };
}

export async function savePolicyItemAction(_prev: PenaltyState, formData: FormData): Promise<PenaltyState> {
  const who = await hr();
  if (!who) return { ok: false, code: "FORBIDDEN" };
  const id = String(formData.get("id") ?? "");
  const steps = formData.getAll("step").map(parsePenaltyCell);
  if (steps.includes(null)) return { ok: false, code: "STEP_UNREADABLE" };
  const item = { category: String(formData.get("category") ?? "").trim().slice(0, 60) || "عام", title: String(formData.get("title") ?? "").trim().slice(0, 160), steps: steps.filter((s): s is number => typeof s === "number") };
  const problem = validatePolicyItem(item);
  if (problem) return { ok: false, code: problem };
  const same = await db.penaltyPolicyItem.findFirst({ where: { companyId: who.companyId, title: item.title, ...(id ? { id: { not: id } } : {}) }, select: { id: true } });
  if (same) return { ok: false, code: "DUPLICATE" };
  if (id) {
    const updated = await db.penaltyPolicyItem.updateMany({ where: { id, companyId: who.companyId }, data: item });
    if (updated.count !== 1) return { ok: false, code: "NOT_FOUND" };
  } else {
    const count = await db.penaltyPolicyItem.count({ where: { companyId: who.companyId } });
    if (count >= MAX_POLICY_ITEMS) return { ok: false, code: "TOO_MANY" };
    await db.penaltyPolicyItem.create({ data: { companyId: who.companyId, ...item, sortOrder: count } });
  }
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "PENALTY_POLICY_ITEM_SAVED", entityType: "PenaltyPolicyItem", entityId: id || undefined, afterData: item });
  done();
  return { ok: true, code: "ITEM_SAVED" };
}

export async function deletePolicyItemAction(formData: FormData): Promise<void> {
  const who = await hr();
  if (!who) return;
  const id = String(formData.get("id") ?? "");
  const removed = await db.penaltyPolicyItem.deleteMany({ where: { id, companyId: who.companyId } });
  if (removed.count) await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "PENALTY_POLICY_ITEM_DELETED", entityType: "PenaltyPolicyItem", entityId: id });
  done();
}

/** The company's own approved policy (PDF or photo), shown to its staff in the app. */
export async function uploadPolicyFileAction(_prev: PenaltyState, formData: FormData): Promise<PenaltyState> {
  const who = await hr();
  if (!who) return { ok: false, code: "FORBIDDEN" };
  const upload = await prepareUpload(formData.get("policyFile"));
  if (!upload.ok) return { ok: false, code: upload.code };
  const before = await db.companySettings.findUnique({ where: { companyId: who.companyId }, select: { penaltyPolicyFileId: true } });
  await db.$transaction(async (tx) => {
    const file = await tx.fileAttachment.create({ data: { companyId: who.companyId, uploadedById: who.userId, purpose: ATTACHMENT_PURPOSE.COMPANY_POLICY, fileName: upload.file.fileName, mimeType: upload.file.mimeType, sizeBytes: upload.file.sizeBytes, data: upload.file.data }, select: { id: true } });
    await tx.companySettings.upsert({ where: { companyId: who.companyId }, create: { companyId: who.companyId, penaltyPolicyFileId: file.id }, update: { penaltyPolicyFileId: file.id } });
    if (before?.penaltyPolicyFileId) await tx.fileAttachment.deleteMany({ where: { id: before.penaltyPolicyFileId, companyId: who.companyId, purpose: ATTACHMENT_PURPOSE.COMPANY_POLICY } });
  });
  await logTenantEvent({ companyId: who.companyId, actorId: who.userId, actorEmail: who.email, action: "PENALTY_POLICY_FILE_UPLOADED", entityType: "FileAttachment" });
  done();
  return { ok: true, code: "FILE_SAVED" };
}

export async function newPenaltyAction(_prev: PenaltyState, formData: FormData): Promise<PenaltyState> {
  const who = await hr();
  if (!who) return { ok: false, code: "FORBIDDEN" };
  const result = await createPenaltyCase(who, { employeeId: String(formData.get("employeeId") ?? ""), policyItemId: String(formData.get("policyItemId") ?? ""), details: String(formData.get("details") ?? ""), ymd: String(formData.get("date") ?? "") });
  if (!result.ok) return { ok: false, code: result.error };
  done();
  return { ok: true, code: "CASE_SAVED" };
}

export async function decidePenaltyAction(_prev: PenaltyState, formData: FormData): Promise<PenaltyState> {
  const who = await hr();
  if (!who) return { ok: false, code: "FORBIDDEN" };
  const approve = formData.get("decision") === "approve";
  const result = await decidePenaltyCase(who, { caseId: String(formData.get("id") ?? ""), approve, notes: String(formData.get("notes") ?? ""), statement: String(formData.get("statement") ?? "") });
  if (!result.ok) return { ok: false, code: result.error };
  done();
  return { ok: true, code: approve ? "APPROVED" : "REJECTED" };
}

export async function deductPenaltyAction(_prev: PenaltyState, formData: FormData): Promise<PenaltyState> {
  const who = await hr();
  if (!who) return { ok: false, code: "FORBIDDEN" };
  const result = await deductPenaltyInRun(who, String(formData.get("id") ?? ""), String(formData.get("runId") ?? ""));
  if (!result.ok) return { ok: false, code: result.error };
  done();
  revalidatePath("/hr/payroll-runs");
  return { ok: true, code: "DEDUCTED", amount: result.amount };
}
