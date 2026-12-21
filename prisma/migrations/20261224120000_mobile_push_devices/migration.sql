CREATE TABLE "MobilePushDevice" (
    "token" VARCHAR(512) NOT NULL,
    "userId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "refreshedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MobilePushDevice_pkey" PRIMARY KEY ("token")
);

CREATE INDEX "MobilePushDevice_companyId_userId_refreshedAt_idx"
    ON "MobilePushDevice"("companyId", "userId", "refreshedAt");

ALTER TABLE "MobilePushDevice"
    ADD CONSTRAINT "MobilePushDevice_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
