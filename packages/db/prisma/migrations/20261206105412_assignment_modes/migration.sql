-- CreateEnum
CREATE TYPE "AssignmentCheck" AS ENUM ('IN_CLASS', 'MANUAL', 'AI');

-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN     "checkDate" DATE,
ADD COLUMN     "checkMode" "AssignmentCheck" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "formats" TEXT[] DEFAULT ARRAY['ZIP']::TEXT[],
ADD COLUMN     "maxAttempts" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "Homework" ADD COLUMN     "assignmentId" TEXT;

-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "githubSha" TEXT,
ADD COLUMN     "githubUrl" TEXT,
ADD COLUMN     "late" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "text" TEXT,
ADD COLUMN     "url" TEXT,
ALTER COLUMN "fileId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "SubmissionImage" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SubmissionImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SubmissionImage_fileId_key" ON "SubmissionImage"("fileId");

-- CreateIndex
CREATE INDEX "SubmissionImage_submissionId_idx" ON "SubmissionImage"("submissionId");

-- CreateIndex
CREATE UNIQUE INDEX "Homework_assignmentId_key" ON "Homework"("assignmentId");

-- AddForeignKey
ALTER TABLE "Homework" ADD CONSTRAINT "Homework_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionImage" ADD CONSTRAINT "SubmissionImage_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionImage" ADD CONSTRAINT "SubmissionImage_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- eski "AI yordam" vazifalari AI rejimiga
UPDATE "Assignment" SET "checkMode" = 'AI' WHERE "aiHelp" = true;
