-- CreateEnum
CREATE TYPE "ChargeKind" AS ENUM ('MONTHLY', 'MANUAL', 'EXCUSED');

-- AlterTable
ALTER TABLE "Charge" ADD COLUMN     "kind" "ChargeKind" NOT NULL DEFAULT 'MONTHLY';

-- CreateTable
CREATE TABLE "ExcusedAbsence" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "creditChargeId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "ExcusedAbsence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExcusedAbsence_creditChargeId_key" ON "ExcusedAbsence"("creditChargeId");

-- CreateIndex
CREATE INDEX "ExcusedAbsence_studentId_groupId_date_idx" ON "ExcusedAbsence"("studentId", "groupId", "date");

-- AddForeignKey
ALTER TABLE "ExcusedAbsence" ADD CONSTRAINT "ExcusedAbsence_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExcusedAbsence" ADD CONSTRAINT "ExcusedAbsence_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExcusedAbsence" ADD CONSTRAINT "ExcusedAbsence_creditChargeId_fkey" FOREIGN KEY ("creditChargeId") REFERENCES "Charge"("id") ON DELETE SET NULL ON UPDATE CASCADE;
