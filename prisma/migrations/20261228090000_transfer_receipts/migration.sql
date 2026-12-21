-- Subscription payment by bank transfer: instructions + uploaded receipts.
ALTER TABLE "SystemSetting" ADD COLUMN "paymentInstructions" TEXT;

ALTER TABLE "Payment" ADD COLUMN "attachmentId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "submittedByUserId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "customerNote" TEXT;
ALTER TABLE "Payment" ADD COLUMN "reviewNote" TEXT;
CREATE UNIQUE INDEX "Payment_attachmentId_key" ON "Payment"("attachmentId");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
