-- CreateEnum
CREATE TYPE "ExamKind" AS ENUM ('TEST', 'PROJECT', 'MIXED', 'OFFLINE');

-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('NOT_CREATED', 'DRAFT', 'SCHEDULED', 'ACTIVE', 'GRADING', 'FINISHED');

-- CreateEnum
CREATE TYPE "ExamFinishReason" AS ENUM ('SUBMITTED', 'TIME_UP', 'VIOLATION', 'AUTO');

-- CreateEnum
CREATE TYPE "RetakeBasis" AS ENUM ('VIOLATION', 'ABSENT');

-- CreateEnum
CREATE TYPE "RetakeStatus" AS ENUM ('SCHEDULED', 'USED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AiStatus" AS ENUM ('NONE', 'PENDING', 'RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "AiJobKind" AS ENUM ('EXAM_PROJECT', 'HOMEWORK');

-- CreateEnum
CREATE TYPE "AiJobStatus" AS ENUM ('PENDING', 'BATCHED', 'RUNNING', 'DONE', 'FAILED');

-- AlterEnum
ALTER TYPE "CoinRuleKind" ADD VALUE 'EXAM_RESULT';

-- AlterEnum
ALTER TYPE "CoinTxKind" ADD VALUE 'EXAM';

-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN     "aiHelp" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "CoinRule" ADD COLUMN     "minPercent" INTEGER;

-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "aiResult" JSONB,
ADD COLUMN     "aiStatus" "AiStatus" NOT NULL DEFAULT 'NONE';

-- CreateTable
CREATE TABLE "MonthlyExam" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "kind" "ExamKind" NOT NULL,
    "status" "ExamStatus" NOT NULL DEFAULT 'NOT_CREATED',
    "title" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "testWeight" INTEGER NOT NULL DEFAULT 50,
    "projectTask" TEXT,
    "figmaUrl" TEXT,
    "aiReview" BOOLEAN NOT NULL DEFAULT true,
    "maxZipMb" INTEGER NOT NULL DEFAULT 20,
    "mockupFileId" TEXT,
    "referenceFileId" TEXT,
    "starterFileId" TEXT,
    "offlineScale" INTEGER,
    "createdById" TEXT,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyExam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamQuestion" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "imageFileId" TEXT,

    CONSTRAINT "ExamQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamOption" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "isCorrect" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ExamOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankQuestion" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "courseId" TEXT,
    "content" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "imageFileId" TEXT,
    "options" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "defaultMinQuestions" INTEGER NOT NULL DEFAULT 10,
    "defaultMaxQuestions" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionLimitRule" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT,
    "courseId" TEXT,
    "minQuestions" INTEGER NOT NULL,
    "maxQuestions" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionLimitRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamAttempt" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "order" JSONB NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "leaves" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finished" BOOLEAN NOT NULL DEFAULT false,
    "finishedAt" TIMESTAMP(3),
    "finishReason" "ExamFinishReason",
    "remainingMsAtFinish" INTEGER,
    "score" INTEGER,
    "points" DOUBLE PRECISION,

    CONSTRAINT "ExamAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamRetake" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "basis" "RetakeBasis" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "status" "RetakeStatus" NOT NULL DEFAULT 'SCHEDULED',
    "previousScore" INTEGER,
    "grantedById" TEXT,
    "usedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamRetake_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamCriterion" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "maxPoints" INTEGER NOT NULL,

    CONSTRAINT "ExamCriterion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CriteriaTemplate" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "criteria" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CriteriaTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectSubmission" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aiStatus" "AiStatus" NOT NULL DEFAULT 'NONE',
    "aiResult" JSONB,
    "aiTruncated" BOOLEAN NOT NULL DEFAULT false,
    "teacherScores" JSONB,
    "teacherComment" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "score" INTEGER,

    CONSTRAINT "ProjectSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiReviewJob" (
    "id" TEXT NOT NULL,
    "kind" "AiJobKind" NOT NULL,
    "targetId" TEXT NOT NULL,
    "status" "AiJobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "batchId" TEXT,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "examId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiReviewJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamResult" (
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "testPercent" INTEGER,
    "projectPercent" INTEGER,
    "finalPercent" INTEGER,
    "absent" BOOLEAN NOT NULL DEFAULT false,
    "coinTxId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamResult_pkey" PRIMARY KEY ("examId","studentId")
);

-- CreateIndex
CREATE INDEX "MonthlyExam_month_status_idx" ON "MonthlyExam"("month", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyExam_groupId_month_key" ON "MonthlyExam"("groupId", "month");

-- CreateIndex
CREATE INDEX "ExamQuestion_examId_position_idx" ON "ExamQuestion"("examId", "position");

-- CreateIndex
CREATE INDEX "BankQuestion_teacherId_idx" ON "BankQuestion"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionLimitRule_teacherId_courseId_key" ON "QuestionLimitRule"("teacherId", "courseId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamAttempt_examId_studentId_key" ON "ExamAttempt"("examId", "studentId");

-- CreateIndex
CREATE INDEX "ExamRetake_examId_status_idx" ON "ExamRetake"("examId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectSubmission_fileId_key" ON "ProjectSubmission"("fileId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectSubmission_examId_studentId_key" ON "ProjectSubmission"("examId", "studentId");

-- CreateIndex
CREATE INDEX "AiReviewJob_status_nextRunAt_idx" ON "AiReviewJob"("status", "nextRunAt");

-- CreateIndex
CREATE INDEX "AiReviewJob_createdAt_idx" ON "AiReviewJob"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExamResult_coinTxId_key" ON "ExamResult"("coinTxId");

-- AddForeignKey
ALTER TABLE "MonthlyExam" ADD CONSTRAINT "MonthlyExam_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyExam" ADD CONSTRAINT "MonthlyExam_mockupFileId_fkey" FOREIGN KEY ("mockupFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyExam" ADD CONSTRAINT "MonthlyExam_referenceFileId_fkey" FOREIGN KEY ("referenceFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyExam" ADD CONSTRAINT "MonthlyExam_starterFileId_fkey" FOREIGN KEY ("starterFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_examId_fkey" FOREIGN KEY ("examId") REFERENCES "MonthlyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamOption" ADD CONSTRAINT "ExamOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankQuestion" ADD CONSTRAINT "BankQuestion_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankQuestion" ADD CONSTRAINT "BankQuestion_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankQuestion" ADD CONSTRAINT "BankQuestion_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionLimitRule" ADD CONSTRAINT "QuestionLimitRule_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionLimitRule" ADD CONSTRAINT "QuestionLimitRule_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamAttempt" ADD CONSTRAINT "ExamAttempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES "MonthlyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamAttempt" ADD CONSTRAINT "ExamAttempt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamRetake" ADD CONSTRAINT "ExamRetake_examId_fkey" FOREIGN KEY ("examId") REFERENCES "MonthlyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamRetake" ADD CONSTRAINT "ExamRetake_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamCriterion" ADD CONSTRAINT "ExamCriterion_examId_fkey" FOREIGN KEY ("examId") REFERENCES "MonthlyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CriteriaTemplate" ADD CONSTRAINT "CriteriaTemplate_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSubmission" ADD CONSTRAINT "ProjectSubmission_examId_fkey" FOREIGN KEY ("examId") REFERENCES "MonthlyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSubmission" ADD CONSTRAINT "ProjectSubmission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSubmission" ADD CONSTRAINT "ProjectSubmission_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamResult" ADD CONSTRAINT "ExamResult_examId_fkey" FOREIGN KEY ("examId") REFERENCES "MonthlyExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamResult" ADD CONSTRAINT "ExamResult_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

