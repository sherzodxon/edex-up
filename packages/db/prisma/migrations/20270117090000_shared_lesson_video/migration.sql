DROP INDEX "GroupLessonEdit_videoFileId_key";

CREATE INDEX "GroupLessonEdit_videoFileId_idx" ON "GroupLessonEdit"("videoFileId");
