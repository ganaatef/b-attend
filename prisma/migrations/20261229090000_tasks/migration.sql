-- Tasks MVP: assign work to one employee, submission, manager review, history.
-- Additive only. To roll back:
--   DELETE FROM "TenantRolePermission" WHERE "permissionKey" IN ('tasks.view','tasks.manage');
--   DROP TABLE "TaskEvent"; DROP TABLE "Task";
--   DROP TYPE "TaskEventType"; DROP TYPE "TaskPriority"; DROP TYPE "TaskStatus";

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'CHANGES_REQUESTED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "TaskEventType" AS ENUM ('CREATED', 'STARTED', 'SUBMITTED', 'APPROVED', 'CHANGES_REQUESTED', 'CANCELLED', 'COMMENTED', 'REMINDED');

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "TaskStatus" NOT NULL DEFAULT 'ASSIGNED',
    "dueAt" TIMESTAMP(3),
    "assigneeEmployeeId" TEXT NOT NULL,
    "assigneeUserId" TEXT,
    "branchId" TEXT,
    "departmentId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "attachmentId" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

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
    "comment" TEXT,
    "attachmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

CONSTRAINT "TaskEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Task_attachmentId_key" ON "Task"("attachmentId");

-- CreateIndex
CREATE INDEX "Task_companyId_status_dueAt_idx" ON "Task"("companyId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "Task_companyId_assigneeEmployeeId_status_idx" ON "Task"("companyId", "assigneeEmployeeId", "status");

-- CreateIndex
CREATE INDEX "Task_companyId_assigneeUserId_idx" ON "Task"("companyId", "assigneeUserId");

-- CreateIndex
CREATE INDEX "Task_companyId_branchId_idx" ON "Task"("companyId", "branchId");

-- CreateIndex
CREATE INDEX "Task_companyId_departmentId_idx" ON "Task"("companyId", "departmentId");

-- CreateIndex
CREATE INDEX "Task_companyId_createdAt_idx" ON "Task"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TaskEvent_attachmentId_key" ON "TaskEvent"("attachmentId");

-- CreateIndex
CREATE INDEX "TaskEvent_taskId_createdAt_idx" ON "TaskEvent"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "TaskEvent_companyId_createdAt_idx" ON "TaskEvent"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assigneeEmployeeId_fkey" FOREIGN KEY ("assigneeEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskEvent" ADD CONSTRAINT "TaskEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskEvent" ADD CONSTRAINT "TaskEvent_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Built-in roles of tenants that already have IAM roles get the new task
-- permissions (new tenants get them from SYSTEM_ROLE_PERMISSIONS in code).
INSERT INTO "TenantRolePermission" ("id", "companyId", "roleId", "permissionKey", "createdAt")
SELECT 'trp_task_' || md5(r."id" || p.key), r."companyId", r."id", p.key, CURRENT_TIMESTAMP
FROM "TenantRole" r
CROSS JOIN (VALUES ('tasks.view'), ('tasks.manage')) AS p(key)
WHERE r."isSystem" = true AND r."code" IN ('OWNER', 'HR_ADMIN', 'BRANCH_MANAGER') AND r."deletedAt" IS NULL
ON CONFLICT ("roleId", "permissionKey") DO NOTHING;
