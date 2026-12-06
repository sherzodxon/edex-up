-- CreateEnum
CREATE TYPE "ContentViewKind" AS ENUM ('LESSON', 'ASSIGNMENT');

-- CreateTable
CREATE TABLE "ContentView" (
    "id" TEXT NOT NULL,
    "kind" "ContentViewKind" NOT NULL,
    "itemId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContentView_groupId_kind_idx" ON "ContentView"("groupId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ContentView_kind_itemId_studentId_key" ON "ContentView"("kind", "itemId", "studentId");

-- AddForeignKey
ALTER TABLE "ContentView" ADD CONSTRAINT "ContentView_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentView" ADD CONSTRAINT "ContentView_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
