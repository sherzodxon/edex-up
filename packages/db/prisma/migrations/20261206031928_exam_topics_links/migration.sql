-- AlterTable
ALTER TABLE "ExamQuestion" ADD COLUMN     "topic" TEXT;

-- AlterTable
ALTER TABLE "ProjectSubmission" ADD COLUMN     "url" TEXT,
ALTER COLUMN "fileId" DROP NOT NULL;
