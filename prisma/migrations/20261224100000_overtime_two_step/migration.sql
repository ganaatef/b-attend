-- Overtime: optional second approval step (manager, then HR) and the minutes
-- each approver accepted. Additive; every company stays on one step.
ALTER TABLE "CompanySettings" ADD COLUMN "overtimeApprovalSteps" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "ApprovalRequest" ADD COLUMN "approvalStep" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ApprovalRequest" ADD COLUMN "firstApprovedById" TEXT;
ALTER TABLE "ApprovalRequest" ADD COLUMN "firstApprovedAt" TIMESTAMP(3);
ALTER TABLE "ApprovalRequest" ADD COLUMN "firstApprovedMinutes" INTEGER;
