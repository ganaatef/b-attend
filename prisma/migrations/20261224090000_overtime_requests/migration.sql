-- Overtime requests (additive). Off for every company until it chooses a mode
-- in Settings -> Work rules; overtimeRequestsFrom is set at that moment so
-- earlier shifts keep today's payroll behaviour.
CREATE TYPE "OvertimeRequestMode" AS ENUM ('OFF', 'AUTO', 'MANUAL');
CREATE TYPE "OvertimeApproverLevel" AS ENUM ('DEPARTMENT', 'BRANCH', 'HR');

ALTER TABLE "CompanySettings" ADD COLUMN "overtimeRequestMode" "OvertimeRequestMode" NOT NULL DEFAULT 'OFF';
ALTER TABLE "CompanySettings" ADD COLUMN "overtimeApproverLevel" "OvertimeApproverLevel" NOT NULL DEFAULT 'BRANCH';
ALTER TABLE "CompanySettings" ADD COLUMN "overtimeRequestsFrom" TIMESTAMP(3);

ALTER TABLE "ApprovalRequest" ADD COLUMN "scheduleId" TEXT;
ALTER TABLE "ApprovalRequest" ADD COLUMN "dedupeKey" TEXT;
ALTER TABLE "ApprovalRequest" ADD COLUMN "proposedMinutes" INTEGER;
ALTER TABLE "ApprovalRequest" ADD COLUMN "approvedMinutes" INTEGER;
CREATE UNIQUE INDEX "ApprovalRequest_dedupeKey_key" ON "ApprovalRequest"("dedupeKey");

ALTER TABLE "Notification" ADD COLUMN "link" TEXT;
