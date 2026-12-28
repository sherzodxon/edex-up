-- AlterTable
ALTER TABLE "BranchSettings" ADD COLUMN     "coinBlockDay" INTEGER,
ADD COLUMN     "shopBlockDay" INTEGER,
ADD COLUMN     "teacherCoins" BOOLEAN NOT NULL DEFAULT true;
