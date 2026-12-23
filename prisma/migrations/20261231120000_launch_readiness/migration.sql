-- Additive only.
-- Longest shift the company allows (was a fixed 16 hours).
ALTER TABLE "CompanySettings" ADD COLUMN "maxShiftMinutes" INTEGER NOT NULL DEFAULT 960;
-- Self-service sign-up (off until the platform owner turns it on) and the read-only demo company.
ALTER TABLE "SystemSetting" ADD COLUMN "selfSignupEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SystemSetting" ADD COLUMN "demoTenantId" TEXT;
-- Attendance brought in from Excel or a fingerprint device file.
ALTER TYPE "PunchSource" ADD VALUE 'IMPORT';
