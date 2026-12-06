-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN     "flagHash" TEXT;

-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "fingerprint" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "flagOk" BOOLEAN;

