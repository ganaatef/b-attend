/**
 * Small uploaded files (a photo or PDF of a medical certificate, say), kept
 * in the database. Photos are re-encoded to JPEG, shrunk and stripped of
 * metadata (EXIF, GPS) before they are stored; PDFs are kept as sent.
 */

import sharp from "sharp";
import type { Prisma } from "@prisma/client";

/** Largest upload accepted, before compression. Vercel caps bodies at 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
/** Longest edge of a stored photo, in pixels. Enough to read a certificate. */
const MAX_IMAGE_EDGE = 2000;

export const ATTACHMENT_PURPOSE = {
  LEAVE_EVIDENCE: "LEAVE_EVIDENCE",
  EMPLOYEE_DOCUMENT: "EMPLOYEE_DOCUMENT",
  PAYMENT_RECEIPT: "PAYMENT_RECEIPT",
  /** A task brief from the manager or a completion file from the assignee. */
  TASK_FILE: "TASK_FILE",
  /** The company's own penalty policy, readable by everyone who works there. */
  COMPANY_POLICY: "COMPANY_POLICY",
  /** Evidence in an investigation: HR and the owner only. */
  INVESTIGATION: "INVESTIGATION",
} as const;

export type UploadError = "FILE_MISSING" | "FILE_TOO_LARGE" | "FILE_TYPE_NOT_ALLOWED";

export interface PreparedFile {
  fileName: string;
  mimeType: "image/jpeg" | "application/pdf";
  sizeBytes: number;
  data: Uint8Array<ArrayBuffer>;
}

/** Whether a value looks like an uploaded file (Web File / Blob). */
export function isUploadedFile(value: unknown): value is File {
  return typeof value === "object" && value !== null && typeof (value as Blob).arrayBuffer === "function" && typeof (value as Blob).size === "number";
}

function safeName(name: string, extension: string) {
  const base = name.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 80) || "document";
  return `${base}.${extension}`;
}

/**
 * Checks and normalizes an upload. Accepts JPEG, PNG, WebP, HEIC (as decoded
 * by sharp) and PDF, decided by the file's content, not its name.
 */
export async function prepareUpload(file: unknown): Promise<{ ok: true; file: PreparedFile } | { ok: false; code: UploadError }> {
  if (!isUploadedFile(file) || file.size === 0) return { ok: false, code: "FILE_MISSING" };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, code: "FILE_TOO_LARGE" };
  const bytes = Buffer.from(await file.arrayBuffer());

  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") {
    return { ok: true, file: { fileName: safeName(file.name || "document", "pdf"), mimeType: "application/pdf", sizeBytes: bytes.length, data: new Uint8Array(bytes) } };
  }

  try {
    const image = sharp(bytes, { limitInputPixels: 50_000_000 });
    const meta = await image.metadata();
    if (!meta.format || !["jpeg", "png", "webp", "heif", "avif", "tiff"].includes(meta.format)) return { ok: false, code: "FILE_TYPE_NOT_ALLOWED" };
    // rotate() applies the camera orientation; no withMetadata() so EXIF/GPS is dropped.
    const out = await image.rotate().resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
    return { ok: true, file: { fileName: safeName(file.name || "photo", "jpg"), mimeType: "image/jpeg", sizeBytes: out.length, data: new Uint8Array(out) } };
  } catch {
    return { ok: false, code: "FILE_TYPE_NOT_ALLOWED" };
  }
}

/** English message per upload error (Arabic in src/lib/server-errors.ts). */
export const UPLOAD_ERROR_MESSAGES: Record<UploadError, string> = {
  FILE_MISSING: "Please attach the document",
  FILE_TOO_LARGE: "The file is larger than 4 MB",
  FILE_TYPE_NOT_ALLOWED: "Only photos (JPG, PNG, HEIC) or PDF files are accepted",
};

type AttachmentWriter = Pick<Prisma.TransactionClient, "fileAttachment">;

/** Saves a prepared file and returns its id. Pass a transaction client to keep it atomic. */
export async function storeAttachment(
  client: AttachmentWriter,
  input: { companyId: string; employeeId: string | null; uploadedById: string | null; purpose: string; file: PreparedFile },
) {
  return client.fileAttachment.create({
    data: {
      companyId: input.companyId,
      employeeId: input.employeeId,
      uploadedById: input.uploadedById,
      purpose: input.purpose,
      fileName: input.file.fileName,
      mimeType: input.file.mimeType,
      sizeBytes: input.file.sizeBytes,
      data: input.file.data,
    },
    select: { id: true },
  });
}
