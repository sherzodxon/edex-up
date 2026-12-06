-- CreateEnum
CREATE TYPE "LessonReportStatus" AS ENUM ('DONE', 'PARTIAL');

-- CreateTable
CREATE TABLE "GroupLessonReport" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "itemId" TEXT NOT NULL,
    "itemTitle" TEXT NOT NULL,
    "status" "LessonReportStatus" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "leftover" TEXT NOT NULL DEFAULT '',
    "advice" TEXT,
    "authorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupLessonReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupExtraLesson" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "afterLessonId" TEXT,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "terms" JSONB NOT NULL DEFAULT '[]',
    "authorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupExtraLesson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GroupLessonReport_groupId_date_key" ON "GroupLessonReport"("groupId", "date");

-- CreateIndex
CREATE INDEX "GroupExtraLesson_groupId_idx" ON "GroupExtraLesson"("groupId");

-- AddForeignKey
ALTER TABLE "GroupLessonReport" ADD CONSTRAINT "GroupLessonReport_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupLessonReport" ADD CONSTRAINT "GroupLessonReport_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupExtraLesson" ADD CONSTRAINT "GroupExtraLesson_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupExtraLesson" ADD CONSTRAINT "GroupExtraLesson_afterLessonId_fkey" FOREIGN KEY ("afterLessonId") REFERENCES "PlanLesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupExtraLesson" ADD CONSTRAINT "GroupExtraLesson_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
