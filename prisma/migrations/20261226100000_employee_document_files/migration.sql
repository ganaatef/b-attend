-- Employee documents (ID, contract, health certificate…) can carry the scan itself.
ALTER TABLE "EmployeeDocument" ADD COLUMN "attachmentId" TEXT;
CREATE UNIQUE INDEX "EmployeeDocument_attachmentId_key" ON "EmployeeDocument"("attachmentId");
ALTER TABLE "EmployeeDocument" ADD CONSTRAINT "EmployeeDocument_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
