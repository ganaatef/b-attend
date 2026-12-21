"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { prepareUpload, UPLOAD_ERROR_MESSAGES } from "@/lib/files/attachments";
import { EMPLOYEE_DOCUMENT_TYPES, uploadOwnDocument, type EmployeeDocumentType } from "@/lib/hr/employee-documents";

export type MyDocumentState = { ok: boolean; error: string };

const MESSAGES = {
  NOT_FOUND: "Document not found.",
  DOCUMENT_ALREADY_ACCEPTED: "This document was already accepted.",
  INVALID_REQUEST: "Choose the document type",
} as const;

/** Web self-service: the signed-in employee uploads one of their documents. */
export async function uploadMyDocumentAction(_prev: MyDocumentState, formData: FormData): Promise<MyDocumentState> {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) return { ok: false, error: "Authentication required" };
  const feature = await canUseHrFeature(s.tenantId, "hr_documents");
  if (!feature.allowed) return { ok: false, error: feature.reason ?? "Not available on your plan" };
  const user = await db.user.findFirst({ where: { id: s.sub, companyId: s.tenantId }, select: { employeeId: true, email: true } });
  if (!user?.employeeId) return { ok: false, error: "No employee profile linked to your account" };

  const upload = await prepareUpload(formData.get("document"));
  if (!upload.ok) return { ok: false, error: UPLOAD_ERROR_MESSAGES[upload.code] };
  const type = String(formData.get("documentType") ?? "");
  const expiry = String(formData.get("expiryDate") ?? "");
  const result = await uploadOwnDocument({
    companyId: s.tenantId,
    employeeId: user.employeeId,
    userId: s.sub,
    userEmail: user.email,
    documentId: String(formData.get("documentId") ?? "") || undefined,
    documentType: (EMPLOYEE_DOCUMENT_TYPES as readonly string[]).includes(type) ? (type as EmployeeDocumentType) : undefined,
    documentNumber: String(formData.get("documentNumber") ?? "").trim().slice(0, 60) || undefined,
    expiryYmd: /^\d{4}-\d{2}-\d{2}$/.test(expiry) ? expiry : undefined,
    file: upload.file,
    source: "web",
  });
  if (!result.ok) return { ok: false, error: MESSAGES[result.code] };
  revalidatePath("/my-documents");
  return { ok: true, error: "" };
}
