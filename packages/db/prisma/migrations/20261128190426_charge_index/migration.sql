-- DropIndex
DROP INDEX "Charge_studentId_groupId_month_key";

-- CreateIndex
CREATE INDEX "Charge_studentId_groupId_month_idx" ON "Charge"("studentId", "groupId", "month");
