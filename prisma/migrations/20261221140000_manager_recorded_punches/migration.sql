-- A manager records an employee's clock-in/out (e.g. at another branch).
-- Additive: new PunchSource value and a nullable Punch.recordedById.
ALTER TYPE "PunchSource" ADD VALUE IF NOT EXISTS 'MANAGER';
ALTER TABLE "Punch" ADD COLUMN "recordedById" TEXT;
