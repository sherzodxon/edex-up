-- CreateEnum
CREATE TYPE "FoundationSection" AS ENUM ('LITERACY', 'PROGRAMMING', 'CYBER');

-- CreateEnum
CREATE TYPE "FoundationVerdict" AS ENUM ('PASSED', 'CONDITIONAL', 'FAILED');

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "isFoundation" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "FoundationQuestion" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "section" "FoundationSection" NOT NULL,
    "content" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "imageFileId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FoundationQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoundationExam" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 40,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FoundationExam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoundationAttempt" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "questions" JSONB NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "leaves" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline" TIMESTAMP(3) NOT NULL,
    "finished" BOOLEAN NOT NULL DEFAULT false,
    "finishedAt" TIMESTAMP(3),
    "finishReason" "ExamFinishReason",
    "literacy" INTEGER,
    "programming" INTEGER,
    "cyber" INTEGER,
    "total" INTEGER,
    "verdict" "FoundationVerdict",
    "tracks" "FoundationSection"[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FoundationAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FoundationQuestion_courseId_section_idx" ON "FoundationQuestion"("courseId", "section");

-- CreateIndex
CREATE UNIQUE INDEX "FoundationExam_groupId_key" ON "FoundationExam"("groupId");

-- CreateIndex
CREATE INDEX "FoundationAttempt_studentId_idx" ON "FoundationAttempt"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "FoundationAttempt_examId_studentId_number_key" ON "FoundationAttempt"("examId", "studentId", "number");

-- AddForeignKey
ALTER TABLE "FoundationQuestion" ADD CONSTRAINT "FoundationQuestion_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoundationQuestion" ADD CONSTRAINT "FoundationQuestion_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoundationExam" ADD CONSTRAINT "FoundationExam_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoundationAttempt" ADD CONSTRAINT "FoundationAttempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES "FoundationExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoundationAttempt" ADD CONSTRAINT "FoundationAttempt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
