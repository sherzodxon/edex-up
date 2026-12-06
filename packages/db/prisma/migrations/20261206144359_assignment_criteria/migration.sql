-- CreateTable
CREATE TABLE "AssignmentCriterion" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "maxPoints" INTEGER NOT NULL,

    CONSTRAINT "AssignmentCriterion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssignmentCriterion_assignmentId_idx" ON "AssignmentCriterion"("assignmentId");

-- AddForeignKey
ALTER TABLE "AssignmentCriterion" ADD CONSTRAINT "AssignmentCriterion_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

