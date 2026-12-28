-- To'lov turlari: Click va Payme (qo'lda belgilanadi)
ALTER TYPE "PaymentMethod" ADD VALUE 'CLICK' BEFORE 'TRANSFER';
ALTER TYPE "PaymentMethod" ADD VALUE 'PAYME' BEFORE 'TRANSFER';

-- Xarajat va oylik qanday to'langan (oldingilari — naqd)
ALTER TABLE "Expense" ADD COLUMN "method" "PaymentMethod" NOT NULL DEFAULT 'CASH';
ALTER TABLE "TeacherPayout" ADD COLUMN "method" "PaymentMethod" NOT NULL DEFAULT 'CASH';

-- Kassa: qo'shilgan, olingan va sanashdagi farq
CREATE TYPE "CashEntryKind" AS ENUM ('IN', 'OUT', 'COUNT');
CREATE TABLE "CashEntry" (
  "id" TEXT NOT NULL,
  "kind" "CashEntryKind" NOT NULL,
  "amount" INTEGER NOT NULL,
  "counted" INTEGER,
  "note" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt" TIMESTAMP(3),
  "voidReason" TEXT,
  CONSTRAINT "CashEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CashEntry_createdAt_idx" ON "CashEntry"("createdAt");
