-- AlterTable
ALTER TABLE "ParentChat" ADD COLUMN     "muted" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "ParentMessage" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sendAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParentMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ParentMessage_dedupeKey_key" ON "ParentMessage"("dedupeKey");

-- CreateIndex
CREATE INDEX "ParentMessage_topic_idx" ON "ParentMessage"("topic");

-- CreateIndex
CREATE INDEX "ParentMessage_sentAt_failedAt_sendAfter_idx" ON "ParentMessage"("sentAt", "failedAt", "sendAfter");

-- CreateIndex
CREATE INDEX "ParentMessage_createdAt_idx" ON "ParentMessage"("createdAt");

-- AddForeignKey
ALTER TABLE "ParentMessage" ADD CONSTRAINT "ParentMessage_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "ParentChat"("chatId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParentMessage" ADD CONSTRAINT "ParentMessage_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

