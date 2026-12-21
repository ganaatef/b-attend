-- Shift swaps between colleagues (additive): colleague accepts, manager approves.
CREATE TYPE "ShiftSwapStatus" AS ENUM ('PENDING_PEER', 'PENDING_MANAGER', 'APPROVED', 'REJECTED', 'DECLINED', 'CANCELLED', 'EXPIRED');

CREATE TABLE "ShiftSwapRequest" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "requesterEmployeeId" TEXT NOT NULL,
    "requesterScheduleId" TEXT NOT NULL,
    "targetEmployeeId" TEXT NOT NULL,
    "targetScheduleId" TEXT,
    "status" "ShiftSwapStatus" NOT NULL DEFAULT 'PENDING_PEER',
    "reason" TEXT,
    "peerRespondedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "managerNotes" TEXT,
    "requestedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ShiftSwapRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ShiftSwapRequest_companyId_status_idx" ON "ShiftSwapRequest"("companyId", "status");
CREATE INDEX "ShiftSwapRequest_requesterEmployeeId_idx" ON "ShiftSwapRequest"("requesterEmployeeId");
CREATE INDEX "ShiftSwapRequest_targetEmployeeId_idx" ON "ShiftSwapRequest"("targetEmployeeId");
ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
