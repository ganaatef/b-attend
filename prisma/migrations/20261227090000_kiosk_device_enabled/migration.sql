-- Kiosk devices can be switched off and on from the admin page.
ALTER TABLE "KioskDevice" ADD COLUMN "enabled" BOOLEAN NOT NULL DEFAULT true;
