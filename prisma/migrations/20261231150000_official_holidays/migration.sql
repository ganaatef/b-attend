-- Additive only: the platform's calendar of official holidays, and which company holidays follow it.
CREATE TABLE "OfficialHoliday" (
  "id" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "occasionDate" TIMESTAMP(3) NOT NULL,
  "name" TEXT NOT NULL,
  "nameAr" TEXT NOT NULL,
  "estimated" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OfficialHoliday_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OfficialHoliday_date_key" ON "OfficialHoliday"("date");
ALTER TABLE "PublicHoliday" ADD COLUMN "officialId" TEXT;
ALTER TABLE "PublicHoliday" ADD COLUMN "customized" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "PublicHoliday_officialId_idx" ON "PublicHoliday"("officialId");
ALTER TABLE "PublicHoliday" ADD CONSTRAINT "PublicHoliday_officialId_fkey" FOREIGN KEY ("officialId") REFERENCES "OfficialHoliday"("id") ON DELETE SET NULL ON UPDATE CASCADE;
