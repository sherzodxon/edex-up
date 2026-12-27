-- DropIndex
DROP INDEX "ContentView_kind_itemId_studentId_key";

-- AlterTable
ALTER TABLE "GroupExtraLesson" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "GroupLessonEdit" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "title" TEXT,
    "content" TEXT,
    "terms" JSONB,
    "videoFileId" TEXT,
    "authorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupLessonEdit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GroupLessonEdit_videoFileId_key" ON "GroupLessonEdit"("videoFileId");

-- CreateIndex
CREATE INDEX "GroupLessonEdit_lessonId_idx" ON "GroupLessonEdit"("lessonId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupLessonEdit_groupId_lessonId_key" ON "GroupLessonEdit"("groupId", "lessonId");

-- CreateIndex
CREATE UNIQUE INDEX "ContentView_kind_itemId_groupId_studentId_key" ON "ContentView"("kind", "itemId", "groupId", "studentId");

-- AddForeignKey
ALTER TABLE "GroupLessonEdit" ADD CONSTRAINT "GroupLessonEdit_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupLessonEdit" ADD CONSTRAINT "GroupLessonEdit_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "PlanLesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupLessonEdit" ADD CONSTRAINT "GroupLessonEdit_videoFileId_fkey" FOREIGN KEY ("videoFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupLessonEdit" ADD CONSTRAINT "GroupLessonEdit_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

