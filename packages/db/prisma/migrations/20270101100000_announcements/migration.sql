ALTER TABLE "ChatMessage" ADD COLUMN "announcementId" TEXT,
ADD COLUMN "imageId" TEXT;

CREATE INDEX "ChatMessage_announcementId_idx" ON "ChatMessage"("announcementId");

CREATE INDEX "ChatMessage_imageId_idx" ON "ChatMessage"("imageId");

ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
