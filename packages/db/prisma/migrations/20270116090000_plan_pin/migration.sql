CREATE TABLE "GroupPlanPin" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "itemId" TEXT NOT NULL,
    "authorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupPlanPin_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GroupPlanPin_groupId_date_key" ON "GroupPlanPin"("groupId", "date");

ALTER TABLE "GroupPlanPin" ADD CONSTRAINT "GroupPlanPin_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupPlanPin" ADD CONSTRAINT "GroupPlanPin_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
