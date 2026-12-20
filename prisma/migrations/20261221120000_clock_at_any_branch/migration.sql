-- Employees HR allows to clock at any company branch (additive, default off).
-- Managers (branch manager, HR admin, company owner) can already do so by role.
ALTER TABLE "Employee" ADD COLUMN "canClockAtAnyBranch" BOOLEAN NOT NULL DEFAULT false;
