-- CreateEnum
CREATE TYPE "CheckKind" AS ENUM ('IN', 'OUT');

-- AlterEnum
ALTER TYPE "AttendanceSource" ADD VALUE 'GEO';

-- CreateTable
CREATE TABLE "BranchSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "radiusM" INTEGER NOT NULL DEFAULT 150,
    "teacherLateMinutes" INTEGER DEFAULT 10,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CheckIn" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CheckKind" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracyM" INTEGER NOT NULL,
    "distanceM" INTEGER NOT NULL,
    "lateMinutes" INTEGER,
    "groups" TEXT[],

    CONSTRAINT "CheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CheckIn_userId_at_idx" ON "CheckIn"("userId", "at");

-- CreateIndex
CREATE INDEX "CheckIn_at_idx" ON "CheckIn"("at");

-- AddForeignKey
ALTER TABLE "CheckIn" ADD CONSTRAINT "CheckIn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
