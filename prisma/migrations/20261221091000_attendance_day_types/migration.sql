-- Day types for attendance (additive enum values):
--   REST_DAY_WORK  worked on the employee's weekly day off
--   HOLIDAY        a public holiday with no work (never ABSENT)
--   HOLIDAY_WORK   worked on a public holiday
ALTER TYPE "AttendanceDayStatus" ADD VALUE IF NOT EXISTS 'REST_DAY_WORK';
ALTER TYPE "AttendanceDayStatus" ADD VALUE IF NOT EXISTS 'HOLIDAY';
ALTER TYPE "AttendanceDayStatus" ADD VALUE IF NOT EXISTS 'HOLIDAY_WORK';
