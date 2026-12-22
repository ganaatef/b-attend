/**
 * An employee uploading their own document scan (staff app and web), either
 * as a new document or onto one HR listed (e.g. marked missing). It always
 * goes to HR review. Callers check the session and the plan.
 */
import { db } from "@/lib/db";
import { ATTACHMENT_PURPOSE, storeAttachment, type PreparedFile } from "@/lib/files/attachments";
import { displayDocumentType } from "@/lib/locale-display";
import { logTenantEvent } from "@/lib/auth/audit";

/** Egyptian hiring documents (مسوغات التعيين) first, then the rest. */
export const EMPLOYEE_DOCUMENT_TYPES = [
  "NATIONAL_ID", "BIRTH_CERTIFICATE", "EDUCATION_CERTIFICATE", "MILITARY_STATUS", "CRIMINAL_RECORD", "PERSONAL_PHOTOS", "WORK_STUB", "INSURANCE_PRINT",
  "INSURANCE_FORM", "SKILL_CERTIFICATE", "HEALTH_CERTIFICATE", "MEDICAL_CERTIFICATE", "CONTRACT", "FOOD_SAFETY_CERTIFICATE", "WORK_PERMIT", "PASSPORT", "OTHER",
] as const;
export type EmployeeDocumentType = (typeof EMPLOYEE_DOCUMENT_TYPES)[number];

/** A form's document choice: a built-in type, or "custom:<name>" for one the company added. */
export async function resolveDocumentChoice(companyId: string, value: string): Promise<{ documentType: EmployeeDocumentType; customName: string | null } | null> {
  if ((EMPLOYEE_DOCUMENT_TYPES as readonly string[]).includes(value)) return { documentType: value as EmployeeDocumentType, customName: null };
  if (!value.startsWith("custom:")) return null;
  const own = await db.companyDocumentType.findFirst({ where: { companyId, name: value.slice(7) }, select: { name: true } });
  return own ? { documentType: "OTHER", customName: own.name } : null;
}

/** Built-in and company documents to choose from. */
export async function documentChoices(companyId: string): Promise<Array<{ value: string; ar: string; en: string }>> {
  const own = await db.companyDocumentType.findMany({ where: { companyId }, orderBy: { createdAt: "asc" }, select: { name: true } });
  const builtIn = EMPLOYEE_DOCUMENT_TYPES.map((value) => ({ value: value as string, ar: displayDocumentType(value, "ar"), en: displayDocumentType(value, "en") }));
  return [...builtIn.slice(0, -1), ...own.map(({ name }) => ({ value: `custom:${name}`, ar: name, en: name })), builtIn[builtIn.length - 1]];
}

export type SelfUploadError = "NOT_FOUND" | "DOCUMENT_ALREADY_ACCEPTED" | "INVALID_REQUEST";

export async function uploadOwnDocument(input: {
  companyId: string;
  employeeId: string;
  userId: string;
  userEmail: string;
  documentId?: string;
  /** A built-in type or "custom:<name>". */
  documentType?: string;
  documentNumber?: string;
  expiryYmd?: string;
  file: PreparedFile;
  source: string;
}): Promise<{ ok: true; id: string; status: string; created: boolean } | { ok: false; code: SelfUploadError }> {
  const { companyId, employeeId } = input;
  if (!input.documentId && !input.documentType) return { ok: false, code: "INVALID_REQUEST" };
  const existing = input.documentId
    ? await db.employeeDocument.findFirst({ where: { id: input.documentId, companyId, employeeId } })
    : null;
  if (input.documentId && !existing) return { ok: false, code: "NOT_FOUND" };
  if (existing?.status === "VALID") return { ok: false, code: "DOCUMENT_ALREADY_ACCEPTED" };

  const choice = input.documentType ? await resolveDocumentChoice(companyId, input.documentType) : null;
  if (!existing && !choice) return { ok: false, code: "INVALID_REQUEST" };

  const doc = await db.$transaction(async (tx) => {
    const attachment = await storeAttachment(tx, { companyId, employeeId, uploadedById: input.userId, purpose: ATTACHMENT_PURPOSE.EMPLOYEE_DOCUMENT, file: input.file });
    const data = {
      attachmentId: attachment.id,
      status: "PENDING_REVIEW" as const,
      ...(input.documentNumber ? { documentNumber: input.documentNumber } : {}),
      ...(input.expiryYmd ? { expiryDate: new Date(`${input.expiryYmd}T00:00:00Z`) } : {}),
    };
    if (existing) {
      const updated = await tx.employeeDocument.update({ where: { id: existing.id }, data });
      if (existing.attachmentId) await tx.fileAttachment.deleteMany({ where: { id: existing.attachmentId, companyId } });
      return updated;
    }
    return tx.employeeDocument.create({ data: { companyId, employeeId, ...choice!, ...data } });
  });

  await logTenantEvent({ companyId, actorId: input.userId, actorEmail: input.userEmail, action: existing ? "DOCUMENT_UPDATED" : "DOCUMENT_CREATED", entityType: "EmployeeDocument", entityId: doc.id, reason: `Uploaded by employee (${input.source})` });
  return { ok: true, id: doc.id, status: doc.status, created: !existing };
}
