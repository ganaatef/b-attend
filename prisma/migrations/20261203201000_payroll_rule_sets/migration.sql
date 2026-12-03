CREATE TABLE "PayrollRuleSet" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "valueJson" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "verifiedByAccountant" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PayrollRuleSet_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollRuleSet_key_effectiveFrom_key" ON "PayrollRuleSet"("key", "effectiveFrom");
CREATE INDEX "PayrollRuleSet_key_idx" ON "PayrollRuleSet"("key");
