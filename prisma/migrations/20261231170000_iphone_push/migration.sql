-- iPhone (Home Screen) phones cannot keep alarms: the server knows only the
-- times and sends a push at each one. The texts stay on the phone.
ALTER TABLE "PushDevice" ADD COLUMN "reminders" TIMESTAMP(3)[] NOT NULL DEFAULT ARRAY[]::TIMESTAMP(3)[];
ALTER TABLE "PushDevice" ADD COLUMN "nextReminderAt" TIMESTAMP(3);
