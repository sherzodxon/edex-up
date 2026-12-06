-- AlterEnum
ALTER TYPE "ChatKind" ADD VALUE 'COURSE';

-- AlterTable
ALTER TABLE "Chat" ADD COLUMN     "courseId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Chat_courseId_key" ON "Chat"("courseId");

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

