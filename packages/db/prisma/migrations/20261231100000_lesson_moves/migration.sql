-- CreateTable
CREATE TABLE "LessonMove" (
    "id" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "roomId" TEXT,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonMove_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LessonMove_toDate_idx" ON "LessonMove"("toDate");

-- CreateIndex
CREATE UNIQUE INDEX "LessonMove_slotId_fromDate_key" ON "LessonMove"("slotId", "fromDate");

-- AddForeignKey
ALTER TABLE "LessonMove" ADD CONSTRAINT "LessonMove_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "ScheduleSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonMove" ADD CONSTRAINT "LessonMove_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonMove" ADD CONSTRAINT "LessonMove_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
