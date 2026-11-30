-- CreateEnum
CREATE TYPE "AttendanceSource" AS ENUM ('MANUAL', 'FACE');

-- CreateEnum
CREATE TYPE "FaceEnrollmentStatus" AS ENUM ('PENDING', 'SYNCED', 'FAILED');

-- CreateEnum
CREATE TYPE "FaceEventResult" AS ENUM ('MARKED', 'ALREADY', 'NO_LESSON', 'UNKNOWN');

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "source" "AttendanceSource" NOT NULL DEFAULT 'MANUAL';

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "facePhotoId" TEXT;

-- CreateTable
CREATE TABLE "FaceDevice" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT,
    "host" TEXT,
    "secretHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaceDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceEnrollment" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "FaceEnrollmentStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FaceEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceEvent" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT,
    "personId" TEXT NOT NULL,
    "studentId" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "result" "FaceEventResult" NOT NULL,
    "groups" TEXT[],
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FaceEnrollment_deviceId_studentId_key" ON "FaceEnrollment"("deviceId", "studentId");

-- CreateIndex
CREATE INDEX "FaceEvent_occurredAt_idx" ON "FaceEvent"("occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_facePhotoId_key" ON "StudentProfile"("facePhotoId");

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_facePhotoId_fkey" FOREIGN KEY ("facePhotoId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceEnrollment" ADD CONSTRAINT "FaceEnrollment_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "FaceDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceEnrollment" ADD CONSTRAINT "FaceEnrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceEvent" ADD CONSTRAINT "FaceEvent_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "FaceDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceEvent" ADD CONSTRAINT "FaceEvent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

