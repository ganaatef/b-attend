-- The company's payroll closing day, the days each run covers, and whether an
-- employee's start date was entered by the company. Additive only. To roll back:
--   ALTER TABLE "CompanySettings" DROP COLUMN "payrollCloseDay";
--   ALTER TABLE "PayrollRun" DROP COLUMN "periodStart", DROP COLUMN "periodEnd";
--   ALTER TABLE "Employee" DROP COLUMN "startDateConfirmed";

ALTER TABLE "CompanySettings" ADD COLUMN "payrollCloseDay" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PayrollRun" ADD COLUMN "periodStart" TIMESTAMP(3), ADD COLUMN "periodEnd" TIMESTAMP(3);
ALTER TABLE "Employee" ADD COLUMN "startDateConfirmed" BOOLEAN NOT NULL DEFAULT false;
