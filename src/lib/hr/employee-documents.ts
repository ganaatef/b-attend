/**
 * An employee uploading their own document scan (staff app and web), either
 * as a new document or onto one HR listed (e.g. marked missing). It always
 * goes to HR review. Callers check the session and the plan.
 */
import { db } from "@/lib/db";
import { ATTACHMENT_PURPOSE, storeAttachment, type PreparedFile } from "@/lib/files/attachments";
import { logTenantEvent } from "@/lib/auth/audit";

export const EMPLOYEE_DOCUMENT_TYPES = ["NATIONAL_ID", "PASSPORT", "WORK_PERMIT", "HEALTH_CERTIFICATE", "FOOD_SAFETY_CERTIFICATE", "CONTRACT", "INSURANCE_FORM", "MEDICAL_CERTIFICATE", "OTHER"] as const;
export type EmployeeDocumentType = (typeof EMPLOYEE_DOCUMENT_TYPES)[number];

export type SelfUploadError = "NOT_FOUND" | "DOCUMENT_ALREADY_ACCEPTED" | "INVALID_REQUEST";

export async function uploadOwnDocument(input: {
  companyId: string;
  employeeId: string;
  userId: string;
  userEmail: string;
  documentId?: string;
  documentType?: EmployeeDocumentType;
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
    return tx.employeeDocument.create({ data: { companyId, employeeId, documentType: input.documentType!, ...data } });
  });

  await logTenantEvent({ companyId, actorId: input.userId, actorEmail: input.userEmail, action: existing ? "DOCUMENT_UPDATED" : "DOCUMENT_CREATED", entityType: "EmployeeDocument", entityId: doc.id, reason: `Uploaded by employee (${input.source})` });
  return { ok: true, id: doc.id, status: doc.status, created: !existing };
}
