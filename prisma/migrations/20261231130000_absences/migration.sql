-- Absences are recorded without anyone pressing a button, from today on.
-- Days before this date are never touched, so no past salary changes.
ALTER TABLE "CompanySettings" ADD COLUMN "autoAbsenceFrom" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "CompanySettings" ADD COLUMN "absenceCheckedAt" TIMESTAMP(3);
ALTER TABLE "CompanySettings" ADD COLUMN "restDaysPerWeek" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Employee" ADD COLUMN "attendanceExempt" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AttendanceDay" ADD COLUMN "absenceKind" TEXT;
