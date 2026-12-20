ALTER TABLE "User" ADD COLUMN "mobilePhoneOnly" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "mobileLoginPhone" VARCHAR(16), ADD COLUMN "mobilePhoneBoundAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_companyId_mobileLoginPhone_key" ON "User"("companyId", "mobileLoginPhone");
CREATE INDEX "User_mobileLoginPhone_idx" ON "User"("mobileLoginPhone");
CREATE TABLE "MobilePhoneChallenge" (
  "id" UUID NOT NULL,
  "phone" VARCHAR(16) NOT NULL,
  "providerSid" VARCHAR(34) NOT NULL,
  "candidateUserIds" TEXT[] NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "checkingUntil" TIMESTAMP(3),
  "verifiedAt" TIMESTAMP(3),
  "selectionDigest" VARCHAR(64),
  "selectionExpiresAt" TIMESTAMP(3),
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MobilePhoneChallenge_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MobilePhoneChallenge_selectionDigest_key" ON "MobilePhoneChallenge"("selectionDigest");
CREATE INDEX "MobilePhoneChallenge_expiresAt_idx" ON "MobilePhoneChallenge"("expiresAt");
