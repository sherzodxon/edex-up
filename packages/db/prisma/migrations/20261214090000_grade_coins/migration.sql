-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CoinRuleKind" ADD VALUE 'GRADE';
ALTER TYPE "CoinRuleKind" ADD VALUE 'HOMEWORK_RESULT';

-- AlterTable
ALTER TABLE "HomeworkResult" ADD COLUMN     "coinTxId" TEXT;

-- AlterTable
ALTER TABLE "LessonGrade" ADD COLUMN     "coinTxId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "HomeworkResult_coinTxId_key" ON "HomeworkResult"("coinTxId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonGrade_coinTxId_key" ON "LessonGrade"("coinTxId");

-- AddForeignKey
ALTER TABLE "LessonGrade" ADD CONSTRAINT "LessonGrade_coinTxId_fkey" FOREIGN KEY ("coinTxId") REFERENCES "CoinTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeworkResult" ADD CONSTRAINT "HomeworkResult_coinTxId_fkey" FOREIGN KEY ("coinTxId") REFERENCES "CoinTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

