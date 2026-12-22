/**
 * Staff app: the employee's own documents (ID, health certificate…).
 * GET lists them; POST uploads a scan, either as a new document or onto one
 * HR already listed (e.g. marked missing). Uploads always go to HR review.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { prepareUpload } from "@/lib/files/attachments";
import { EMPLOYEE_DOCUMENT_TYPES as DOCUMENT_TYPES, documentChoices, uploadOwnDocument } from "@/lib/hr/employee-documents";

const UploadSchema = z.object({
  documentId: z.string().min(1).optional(),
  documentType: z.string().min(1).max(200).optional(),
  documentNumber: z.string().trim().max(60).optional(),
  expiryDate: z.string().date().optional(),
}).refine((v) => v.documentId || v.documentType, { message: "documentId or documentType" });

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const documents = await db.employeeDocument.findMany({
    where: { companyId: context.employee.companyId, employeeId: context.employee.id },
    include: { attachment: { select: { id: true, mimeType: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({
    types: DOCUMENT_TYPES,
    // Labelled choices, with the documents this company added itself.
    choices: await documentChoices(context.employee.companyId),
    documents: documents.map((d) => ({
      id: d.id,
      type: d.documentType,
      customName: d.customName,
      number: d.documentNumber,
      expiryDate: day(d.expiryDate),
      status: d.status,
      file: d.attachment,
      // The employee may (re)upload unless HR already accepted it.
      canUpload: d.status !== "VALID",
    })),
  });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const companyId = context.employee.companyId;
  const feature = await canUseHrFeature(companyId, "hr_documents");
  if (!feature.allowed) return NextResponse.json({ error: "DOCUMENTS_FEATURE_UNAVAILABLE" }, { status: 403 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const parsed = UploadSchema.safeParse({
    documentId: form.get("documentId") || undefined,
    documentType: form.get("documentType") || undefined,
    documentNumber: form.get("documentNumber") || undefined,
    expiryDate: form.get("expiryDate") || undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const upload = await prepareUpload(form.get("document"));
  if (!upload.ok) {
    const status = upload.code === "FILE_MISSING" ? 400 : upload.code === "FILE_TOO_LARGE" ? 413 : 415;
    return NextResponse.json({ error: upload.code }, { status });
  }

  const result = await uploadOwnDocument({
    companyId,
    employeeId: context.employee.id,
    userId: context.user.id,
    userEmail: context.user.email,
    documentId: parsed.data.documentId,
    documentType: parsed.data.documentType,
    documentNumber: parsed.data.documentNumber,
    expiryYmd: parsed.data.expiryDate,
    file: upload.file,
    source: "B-Attend Staff",
  });
  if (!result.ok) {
    const status = result.code === "NOT_FOUND" ? 404 : result.code === "DOCUMENT_ALREADY_ACCEPTED" ? 409 : 400;
    return NextResponse.json({ error: result.code }, { status });
  }
  return NextResponse.json({ id: result.id, status: result.status }, { status: result.created ? 201 : 200 });
}
