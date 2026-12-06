-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN     "requiredFiles" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "validation" JSONB;

