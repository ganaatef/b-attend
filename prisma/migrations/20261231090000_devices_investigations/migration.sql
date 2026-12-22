-- One phone per employee, and investigations. Additive only. To roll back:
--   DROP TABLE "InvestigationEntry"; DROP TABLE "Investigation"; DROP TABLE "EmployeeDevice";
--   DROP TYPE "InvestigationEntryKind"; DROP TYPE "InvestigationOutcome"; DROP TYPE "InvestigationStatus"; DROP TYPE "EmployeeDeviceStatus";
--   ALTER TABLE "CompanySettings" DROP COLUMN "deviceLockMode";

-- CreateEnum
CREATE TYPE "EmployeeDeviceStatus" AS ENUM ('ACTIVE', 'PENDING', 'REVOKED');

-- CreateEnum
CREATE TYPE "InvestigationStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "InvestigationOutcome" AS ENUM ('NO_ACTION', 'PENALTY', 'TERMINATION_REFERRAL');

-- CreateEnum
CREATE TYPE "InvestigationEntryKind" AS ENUM ('QUESTION', 'ANSWER', 'WITNESS', 'NOTE');

-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "deviceLockMode" TEXT NOT NULL DEFAULT 'ON';

-- CreateTable
CREATE TABLE "EmployeeDevice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "deviceHash" TEXT NOT NULL,
    "label" TEXT,
    "status" "EmployeeDeviceStatus" NOT NULL DEFAULT 'ACTIVE',
    "activeEmployee" TEXT,
    "activeDevice" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Investigation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT,
    "occurredOn" TIMESTAMP(3) NOT NULL,
    "discoveredOn" TIMESTAMP(3) NOT NULL,
    "status" "InvestigationStatus" NOT NULL DEFAULT 'OPEN',
    "openedById" TEXT NOT NULL,
    "suspendedFrom" TIMESTAMP(3),
    "suspendedUntil" TIMESTAMP(3),
    "outcome" "InvestigationOutcome",
    "outcomeNotes" TEXT,
    "penaltyCaseId" TEXT,
    "closedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Investigation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvestigationEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "investigationId" TEXT NOT NULL,
    "kind" "InvestigationEntryKind" NOT NULL,
    "text" TEXT NOT NULL,
    "speaker" TEXT,
    "authorId" TEXT NOT NULL,
    "attachmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvestigationEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeDevice_activeEmployee_key" ON "EmployeeDevice"("activeEmployee");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeDevice_activeDevice_key" ON "EmployeeDevice"("activeDevice");

-- CreateIndex
CREATE INDEX "EmployeeDevice_companyId_status_idx" ON "EmployeeDevice"("companyId", "status");

-- CreateIndex
CREATE INDEX "EmployeeDevice_employeeId_idx" ON "EmployeeDevice"("employeeId");

-- CreateIndex
CREATE INDEX "Investigation_companyId_status_idx" ON "Investigation"("companyId", "status");

-- CreateIndex
CREATE INDEX "Investigation_employeeId_idx" ON "Investigation"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Investigation_companyId_number_key" ON "Investigation"("companyId", "number");

-- CreateIndex
CREATE INDEX "InvestigationEntry_investigationId_createdAt_idx" ON "InvestigationEntry"("investigationId", "createdAt");

-- CreateIndex
CREATE INDEX "InvestigationEntry_attachmentId_idx" ON "InvestigationEntry"("attachmentId");

-- AddForeignKey
ALTER TABLE "EmployeeDevice" ADD CONSTRAINT "EmployeeDevice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDevice" ADD CONSTRAINT "EmployeeDevice_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Investigation" ADD CONSTRAINT "Investigation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Investigation" ADD CONSTRAINT "Investigation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvestigationEntry" ADD CONSTRAINT "InvestigationEntry_investigationId_fkey" FOREIGN KEY ("investigationId") REFERENCES "Investigation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
