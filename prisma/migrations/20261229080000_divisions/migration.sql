-- Directorates (إدارات): a company-defined level above departments.
-- Additive only. To roll back:
--   ALTER TABLE "Employee" DROP COLUMN "divisionId"; ALTER TABLE "Department" DROP COLUMN "divisionId";
--   DROP TABLE "DivisionBranch"; DROP TABLE "Division";

-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "divisionId" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "divisionId" TEXT;

-- CreateTable
CREATE TABLE "Division" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "description" TEXT,
    "managerUserId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Division_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DivisionBranch" (
    "companyId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DivisionBranch_pkey" PRIMARY KEY ("divisionId","branchId")
);

-- CreateIndex
CREATE INDEX "Division_companyId_idx" ON "Division"("companyId");

-- CreateIndex
CREATE INDEX "Division_companyId_managerUserId_idx" ON "Division"("companyId", "managerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Division_companyId_name_key" ON "Division"("companyId", "name");

-- CreateIndex
CREATE INDEX "DivisionBranch_companyId_branchId_idx" ON "DivisionBranch"("companyId", "branchId");

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Division" ADD CONSTRAINT "Division_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DivisionBranch" ADD CONSTRAINT "DivisionBranch_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DivisionBranch" ADD CONSTRAINT "DivisionBranch_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
