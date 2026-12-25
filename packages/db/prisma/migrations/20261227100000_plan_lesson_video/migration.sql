-- PlanLesson
ALTER TABLE "PlanLesson" ADD COLUMN "videoFileId" TEXT;
CREATE UNIQUE INDEX "PlanLesson_videoFileId_key" ON "PlanLesson"("videoFileId");
ALTER TABLE "PlanLesson" ADD CONSTRAINT "PlanLesson_videoFileId_fkey" FOREIGN KEY ("videoFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- GroupExtraLesson
ALTER TABLE "GroupExtraLesson" ADD COLUMN "videoFileId" TEXT;
CREATE UNIQUE INDEX "GroupExtraLesson_videoFileId_key" ON "GroupExtraLesson"("videoFileId");
ALTER TABLE "GroupExtraLesson" ADD CONSTRAINT "GroupExtraLesson_videoFileId_fkey" FOREIGN KEY ("videoFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
