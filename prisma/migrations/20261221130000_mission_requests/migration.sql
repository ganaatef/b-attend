-- Missions (مأمورية, off-site work). Additive: new enum, new table, and a
-- nullable Punch.missionId linking a punch made outside the geofence on an
-- approved mission day.
CREATE TYPE "MissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TABLE "MissionRequest" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "location" TEXT,
    "status" "MissionStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MissionRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MissionRequest_companyId_status_idx" ON "MissionRequest"("companyId", "status");
CREATE INDEX "MissionRequest_companyId_employeeId_date_idx" ON "MissionRequest"("companyId", "employeeId", "date");

ALTER TABLE "MissionRequest" ADD CONSTRAINT "MissionRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MissionRequest" ADD CONSTRAINT "MissionRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Punch" ADD COLUMN "missionId" TEXT;
ALTER TABLE "Punch" ADD CONSTRAINT "Punch_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "MissionRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
