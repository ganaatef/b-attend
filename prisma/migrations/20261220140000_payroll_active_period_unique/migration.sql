-- Allow a replacement for a cancelled payroll while keeping historical runs.
-- Create the replacement constraint before removing the stricter index.
BEGIN;
CREATE UNIQUE INDEX "PayrollRun_active_companyId_month_year_key"
ON "PayrollRun"("companyId", "month", "year")
WHERE "status" <> 'CANCELLED'::"PayrollRunStatus";
DROP INDEX "PayrollRun_companyId_month_year_key";
COMMIT;
