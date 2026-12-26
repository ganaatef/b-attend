-- Separate platform-admin native push; no changes to tenant PushDevice.
CREATE TABLE "PlatformPushSession" (
  "id" TEXT NOT NULL,
  "platformUserId" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "PlatformPushSession_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlatformPushDevice" (
  "installationId" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'ar',
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformPushDevice_pkey" PRIMARY KEY ("installationId")
);
CREATE INDEX "PlatformPushSession_platformUserId_revokedAt_expiresAt_idx" ON "PlatformPushSession"("platformUserId", "revokedAt", "expiresAt");
CREATE UNIQUE INDEX "PlatformPushDevice_token_key" ON "PlatformPushDevice"("token");
CREATE INDEX "PlatformPushDevice_sessionId_idx" ON "PlatformPushDevice"("sessionId");
ALTER TABLE "PlatformPushSession" ADD CONSTRAINT "PlatformPushSession_platformUserId_fkey" FOREIGN KEY ("platformUserId") REFERENCES "PlatformUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlatformPushDevice" ADD CONSTRAINT "PlatformPushDevice_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PlatformPushSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
