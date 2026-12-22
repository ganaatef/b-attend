-- Penalty policy and cases, company-specific hiring documents. Additive only. To roll back:
--   DROP TABLE "PenaltyCase"; DROP TABLE "PenaltyPolicyItem"; DROP TABLE "CompanyDocumentType"; DROP TYPE "PenaltyCaseStatus";
--   ALTER TABLE "CompanySettings" DROP COLUMN "penaltyPolicyFileId"; ALTER TABLE "EmployeeDocument" DROP COLUMN "customName";
--   (The added "DocumentType" values stay; they are harmless when unused.)

ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'BIRTH_CERTIFICATE';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'EDUCATION_CERTIFICATE';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'MILITARY_STATUS';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'CRIMINAL_RECORD';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'PERSONAL_PHOTOS';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'WORK_STUB';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'INSURANCE_PRINT';
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'SKILL_CERTIFICATE';

ALTER TABLE "EmployeeDocument" ADD COLUMN "customName" TEXT;
ALTER TABLE "CompanySettings" ADD COLUMN "penaltyPolicyFileId" TEXT;

CREATE TYPE "PenaltyCaseStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "CompanyDocumentType" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CompanyDocumentType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CompanyDocumentType_companyId_name_key" ON "CompanyDocumentType"("companyId", "name");

CREATE TABLE "PenaltyPolicyItem" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "steps" DOUBLE PRECISION[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PenaltyPolicyItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PenaltyPolicyItem_companyId_title_key" ON "PenaltyPolicyItem"("companyId", "title");
CREATE INDEX "PenaltyPolicyItem_companyId_sortOrder_idx" ON "PenaltyPolicyItem"("companyId", "sortOrder");

CREATE TABLE "PenaltyCase" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "policyItemId" TEXT,
    "title" TEXT NOT NULL,
    "details" TEXT,
    "occurredOn" TIMESTAMP(3) NOT NULL,
    "occurrence" INTEGER NOT NULL DEFAULT 1,
    "days" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "employeeStatement" TEXT,
    "statementAt" TIMESTAMP(3),
    "status" "PenaltyCaseStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNotes" TEXT,
    "warningId" TEXT,
    "adjustmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PenaltyCase_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PenaltyCase_companyId_status_idx" ON "PenaltyCase"("companyId", "status");
CREATE INDEX "PenaltyCase_companyId_employeeId_occurredOn_idx" ON "PenaltyCase"("companyId", "employeeId", "occurredOn");

ALTER TABLE "CompanyDocumentType" ADD CONSTRAINT "CompanyDocumentType_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PenaltyPolicyItem" ADD CONSTRAINT "PenaltyPolicyItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PenaltyCase" ADD CONSTRAINT "PenaltyCase_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PenaltyCase" ADD CONSTRAINT "PenaltyCase_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PenaltyCase" ADD CONSTRAINT "PenaltyCase_policyItemId_fkey" FOREIGN KEY ("policyItemId") REFERENCES "PenaltyPolicyItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
