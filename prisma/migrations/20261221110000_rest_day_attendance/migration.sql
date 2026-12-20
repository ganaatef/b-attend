-- Rest-day attendance per department (additive). Default true: an employee
-- who comes in on a day off or a public holiday can still clock in; the day is
-- recorded as rest-day / holiday work instead of being refused.
ALTER TABLE "Department" ADD COLUMN "allowClockOnDaysOff" BOOLEAN NOT NULL DEFAULT true;
