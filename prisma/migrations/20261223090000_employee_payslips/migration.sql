-- Lets a company show employees their own approved payslips in the staff app.
-- Additive, off by default: nothing changes until a company turns it on.
ALTER TABLE "CompanySettings" ADD COLUMN "showPayslipsToEmployees" BOOLEAN NOT NULL DEFAULT false;
