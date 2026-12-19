-- Sales-led onboarding: the public request form asks for the city.
-- Additive only: one nullable column, no data changes.
ALTER TABLE "Lead" ADD COLUMN "city" TEXT;
