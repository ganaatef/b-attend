-- Each company sets up its own payroll statutory rules (insurance, tax, martyrs fund).
ALTER TABLE "CompanySettings" ADD COLUMN "statutoryConfig" TEXT;
ALTER TABLE "PayrollProfile" ADD COLUMN "statutoryExempt" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PayrollProfile" ADD COLUMN "statutoryBorneBy" TEXT;
ALTER TABLE "PayrollRunLine" ADD COLUMN "statutoryCompanyPaid" INTEGER NOT NULL DEFAULT 0;
