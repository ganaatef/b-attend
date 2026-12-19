-- Department-based employee code numbering (additive only).
ALTER TABLE "Department" ADD COLUMN "employeeCodeStart" INTEGER;
ALTER TABLE "Department" ADD COLUMN "employeeCodeEnd" INTEGER;
ALTER TABLE "Department" ADD COLUMN "nextEmployeeNumber" INTEGER;
