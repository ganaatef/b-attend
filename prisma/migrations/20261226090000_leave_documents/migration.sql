-- Leave types can require a supporting document (e.g. a medical certificate).
ALTER TABLE "LeaveType" ADD COLUMN "requiresDocument" BOOLEAN NOT NULL DEFAULT false;

-- Sick leave needs a medical certificate by default.
UPDATE "LeaveType" SET "requiresDocument" = true WHERE "code" = 'SICK';

-- Small uploaded files (photos / PDFs) kept in the database.
CREATE TABLE "FileAttachment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT,
    "uploadedById" TEXT,
    "purpose" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileAttachment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "FileAttachment_companyId_idx" ON "FileAttachment"("companyId");
CREATE INDEX "FileAttachment_employeeId_idx" ON "FileAttachment"("employeeId");
ALTER TABLE "FileAttachment" ADD CONSTRAINT "FileAttachment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest" ADD COLUMN "attachmentId" TEXT;
CREATE UNIQUE INDEX "LeaveRequest_attachmentId_key" ON "LeaveRequest"("attachmentId");
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
