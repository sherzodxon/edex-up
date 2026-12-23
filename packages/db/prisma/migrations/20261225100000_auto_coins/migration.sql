-- AlterEnum
ALTER TYPE "CoinRuleKind" ADD VALUE 'PAYMENT_ON_TIME';

-- AlterTable
ALTER TABLE "CoinTransaction" ADD COLUMN "dedupeKey" TEXT;
ALTER TABLE "Submission" ADD COLUMN "coinTxId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CoinTransaction_dedupeKey_key" ON "CoinTransaction"("dedupeKey");
CREATE UNIQUE INDEX "Submission_coinTxId_key" ON "Submission"("coinTxId");

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_coinTxId_fkey" FOREIGN KEY ("coinTxId") REFERENCES "CoinTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
