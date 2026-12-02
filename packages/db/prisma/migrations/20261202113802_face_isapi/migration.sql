-- AlterTable
ALTER TABLE "FaceDevice" ADD COLUMN     "eventCursor" TIMESTAMP(3),
ADD COLUMN     "firmware" TEXT,
ADD COLUMN     "isapiPasswordEnc" TEXT,
ADD COLUMN     "isapiUser" TEXT,
ADD COLUMN     "model" TEXT;

-- AlterTable
ALTER TABLE "FaceEvent" ADD COLUMN     "externalId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "FaceEvent_deviceId_externalId_key" ON "FaceEvent"("deviceId", "externalId");

