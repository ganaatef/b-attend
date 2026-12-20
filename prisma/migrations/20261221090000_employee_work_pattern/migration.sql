-- Per-employee work pattern (additive): own daily working minutes and own weekly
-- days off. Both nullable; null keeps the shift policy's values.
ALTER TABLE "Employee" ADD COLUMN "dailyWorkMinutes" INTEGER;
ALTER TABLE "Employee" ADD COLUMN "weeklyDaysOff" TEXT;
