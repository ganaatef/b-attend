-- Tasks: assign work to one employee, report (done / not done, files), manager review, history.
-- Additive only. To roll back:
--   DELETE FROM "TenantRolePermission" WHERE "permissionKey" IN ('tasks.view','tasks.manage');
--   DROP TABLE "TaskChecklistItem"; DROP TABLE "TaskTemplate"; DROP TABLE "TaskFile"; DROP TABLE "TaskEvent"; DROP TABLE "Task"; DROP TABLE "TaskRecurrence";
--   DROP TYPE "TaskEventType"; DROP TYPE "TaskOutcome"; DROP TYPE "TaskPriority"; DROP TYPE "TaskStatus"; DROP TYPE "TaskFrequency";

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'CHANGES_REQUESTED', 'COMPLETED', 'NOT_COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "TaskOutcome" AS ENUM ('DONE', 'NOT_DONE');

-- CreateEnum
CREATE TYPE "TaskEventType" AS ENUM ('CREATED', 'STARTED', 'SUBMITTED', 'APPROVED', 'CHANGES_REQUESTED', 'CANCELLED', 'COMMENTED', 'REMINDED', 'CHECKLIST');

-- CreateEnum
CREATE TYPE "TaskFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "TaskStatus" NOT NULL DEFAULT 'ASSIGNED',
    "dueAt" TIMESTAMP(3),
    "requiresPhoto" BOOLEAN NOT NULL DEFAULT false,
    "assigneeEmployeeId" TEXT NOT NULL,
    "assigneeUserId" TEXT,
    "divisionId" TEXT,
    "branchId" TEXT,
    "departmentId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "batchId" TEXT,
    "lastOutcome" "TaskOutcome",
    "submittedAt" TIMESTAMP(3),
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "recurrenceId" TEXT,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskEvent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "type" "TaskEventType" NOT NULL,
    "actorUserId" TEXT,
    "fromStatus" "TaskStatus",
    "toStatus" "TaskStatus",
    "outcome" "TaskOutcome",
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskFile" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "eventId" TEXT,
    "attachmentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskChecklistItem" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "doneByUserId" TEXT,

    CONSTRAINT "TaskChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskTemplate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "checklist" TEXT[],
    "requiresPhoto" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskRecurrence" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "checklist" TEXT[],
    "requiresPhoto" BOOLEAN NOT NULL DEFAULT false,
    "assigneeEmployeeIds" TEXT[],
    "frequency" "TaskFrequency" NOT NULL,
    "weekdays" TEXT,
    "monthDay" INTEGER,
    "dueTime" TEXT NOT NULL DEFAULT '17:00',
    "startYmd" TEXT NOT NULL,
    "endYmd" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastGeneratedYmd" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskRecurrence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Task_companyId_status_dueAt_idx" ON "Task"("companyId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "Task_recurrenceId_idx" ON "Task"("recurrenceId");

-- CreateIndex
CREATE INDEX "Task_companyId_assigneeEmployeeId_status_idx" ON "Task"("companyId", "assigneeEmployeeId", "status");

-- CreateIndex
CREATE INDEX "Task_companyId_assigneeUserId_idx" ON "Task"("companyId", "assigneeUserId");

-- CreateIndex
CREATE INDEX "Task_companyId_divisionId_idx" ON "Task"("companyId", "divisionId");

-- CreateIndex
CREATE INDEX "Task_companyId_branchId_idx" ON "Task"("companyId", "branchId");

-- CreateIndex
CREATE INDEX "Task_companyId_departmentId_idx" ON "Task"("companyId", "departmentId");

-- CreateIndex
CREATE INDEX "Task_companyId_createdAt_idx" ON "Task"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Task_companyId_batchId_idx" ON "Task"("companyId", "batchId");

-- CreateIndex
CREATE INDEX "TaskEvent_taskId_createdAt_idx" ON "TaskEvent"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "TaskEvent_companyId_createdAt_idx" ON "TaskEvent"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "TaskFile_taskId_idx" ON "TaskFile"("taskId");

-- CreateIndex
CREATE INDEX "TaskFile_eventId_idx" ON "TaskFile"("eventId");

-- CreateIndex
CREATE INDEX "TaskFile_attachmentId_idx" ON "TaskFile"("attachmentId");

-- CreateIndex
CREATE INDEX "TaskChecklistItem_taskId_position_idx" ON "TaskChecklistItem"("taskId", "position");

-- CreateIndex
CREATE INDEX "TaskTemplate_companyId_idx" ON "TaskTemplate"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskTemplate_companyId_name_key" ON "TaskTemplate"("companyId", "name");

-- CreateIndex
CREATE INDEX "TaskRecurrence_companyId_active_idx" ON "TaskRecurrence"("companyId", "active");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assigneeEmployeeId_fkey" FOREIGN KEY ("assigneeEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_recurrenceId_fkey" FOREIGN KEY ("recurrenceId") REFERENCES "TaskRecurrence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskEvent" ADD CONSTRAINT "TaskEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskFile" ADD CONSTRAINT "TaskFile_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskFile" ADD CONSTRAINT "TaskFile_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TaskEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskFile" ADD CONSTRAINT "TaskFile_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "FileAttachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskChecklistItem" ADD CONSTRAINT "TaskChecklistItem_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecurrence" ADD CONSTRAINT "TaskRecurrence_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Built-in roles of tenants that already have IAM roles get the new task
-- permissions (new tenants get them from SYSTEM_ROLE_PERMISSIONS in code).
INSERT INTO "TenantRolePermission" ("id", "companyId", "roleId", "permissionKey", "createdAt")
SELECT 'trp_task_' || md5(r."id" || p.key), r."companyId", r."id", p.key, CURRENT_TIMESTAMP
FROM "TenantRole" r
CROSS JOIN (VALUES ('tasks.view'), ('tasks.manage')) AS p(key)
WHERE r."isSystem" = true AND r."code" IN ('OWNER', 'HR_ADMIN', 'BRANCH_MANAGER') AND r."deletedAt" IS NULL
ON CONFLICT ("roleId", "permissionKey") DO NOTHING;
