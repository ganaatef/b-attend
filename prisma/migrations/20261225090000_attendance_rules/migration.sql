-- Company penalty and incentive rules applied by payroll (additive). No rule
-- exists or is active for any company until HR adds and switches it on.
CREATE TYPE "AttendanceRuleKind" AS ENUM ('PENALTY', 'INCENTIVE');
CREATE TYPE "AttendanceRuleTrigger" AS ENUM ('LATE', 'EARLY_LEAVE', 'ABSENT', 'MISSING_CLOCK_OUT', 'PERFECT_ATTENDANCE');
CREATE TYPE "AttendanceRuleAmountType" AS ENUM ('DAY_FRACTION', 'FIXED');

CREATE TABLE "AttendanceRule" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" "AttendanceRuleKind" NOT NULL,
    "trigger" "AttendanceRuleTrigger" NOT NULL,
    "minMinutes" INTEGER NOT NULL DEFAULT 0,
    "maxMinutes" INTEGER,
    "fromOccurrence" INTEGER NOT NULL DEFAULT 1,
    "toOccurrence" INTEGER,
    "amountType" "AttendanceRuleAmountType" NOT NULL DEFAULT 'DAY_FRACTION',
    "value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "effectiveFrom" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AttendanceRule_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AttendanceRule_companyId_idx" ON "AttendanceRule"("companyId");
CREATE INDEX "AttendanceRule_companyId_active_idx" ON "AttendanceRule"("companyId", "active");
ALTER TABLE "AttendanceRule" ADD CONSTRAINT "AttendanceRule_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollRunLine" ADD COLUMN "ruleDeductions" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PayrollRunLine" ADD COLUMN "ruleIncentives" INTEGER NOT NULL DEFAULT 0;
