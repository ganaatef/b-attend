-- Company overtime and holiday-work pay rules (additive: new enum, new columns
-- with defaults). Defaults follow Egyptian Labour Law 14/2025 (day overtime
-- x1.35, night x1.70, rest-day and public-holiday work x2), so payroll results
-- for overtime stay the same until a company changes them, except that extra
-- time under 30 minutes on a day is no longer overtime.
CREATE TYPE "WorkCompensation" AS ENUM ('NONE', 'COMP_DAY');

ALTER TABLE "CompanySettings" ADD COLUMN "overtimeEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "CompanySettings" ADD COLUMN "overtimeMinMinutes" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "CompanySettings" ADD COLUMN "dayOvertimeRate" DOUBLE PRECISION NOT NULL DEFAULT 1.35;
ALTER TABLE "CompanySettings" ADD COLUMN "nightOvertimeRate" DOUBLE PRECISION NOT NULL DEFAULT 1.7;
ALTER TABLE "CompanySettings" ADD COLUMN "restDayWorkRate" DOUBLE PRECISION NOT NULL DEFAULT 2;
ALTER TABLE "CompanySettings" ADD COLUMN "restDayCompensation" "WorkCompensation" NOT NULL DEFAULT 'NONE';
ALTER TABLE "CompanySettings" ADD COLUMN "holidayWorkRate" DOUBLE PRECISION NOT NULL DEFAULT 2;
ALTER TABLE "CompanySettings" ADD COLUMN "holidayCompensation" "WorkCompensation" NOT NULL DEFAULT 'NONE';
