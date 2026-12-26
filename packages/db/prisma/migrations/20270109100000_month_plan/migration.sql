-- CreateTable
CREATE TABLE "MonthPlan" (
    "month" TEXT NOT NULL,
    "income" INTEGER,
    "newStudents" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthPlan_pkey" PRIMARY KEY ("month")
);
