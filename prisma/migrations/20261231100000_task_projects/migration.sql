-- Task projects and dependencies. Additive only. To roll back:
--   ALTER TABLE "Task" DROP COLUMN "projectId", DROP COLUMN "dependsOnId"; DROP TABLE "TaskProject";
--   (the enum value "EDITED" may stay)

ALTER TYPE "TaskEventType" ADD VALUE 'EDITED';

CREATE TABLE "TaskProject" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "dueOn" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaskProject_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TaskProject_companyId_closedAt_idx" ON "TaskProject"("companyId", "closedAt");
ALTER TABLE "TaskProject" ADD CONSTRAINT "TaskProject_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Task" ADD COLUMN "projectId" TEXT, ADD COLUMN "dependsOnId" TEXT;
CREATE INDEX "Task_projectId_idx" ON "Task"("projectId");
CREATE INDEX "Task_dependsOnId_idx" ON "Task"("dependsOnId");
ALTER TABLE "Task" ADD CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TaskProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Task" ADD CONSTRAINT "Task_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;
