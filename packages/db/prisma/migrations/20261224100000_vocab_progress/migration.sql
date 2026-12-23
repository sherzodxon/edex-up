-- Kurs tili (so'zlarni ovozli o'qish uchun); mavjud til kurslariga nomidan qo'yiladi, admin o'zgartira oladi
ALTER TABLE "Course" ADD COLUMN "language" TEXT;
UPDATE "Course" SET "language" = CASE
  WHEN "name" ILIKE '%ingliz%' OR "name" ILIKE '%english%' OR "name" ILIKE '%ielts%' THEN 'en'
  WHEN "name" ILIKE '%rus%' THEN 'ru'
  WHEN "name" ILIKE '%nemis%' THEN 'de'
  WHEN "name" ILIKE '%arab%' THEN 'ar'
END WHERE "type" = 'LANGUAGE';

-- CreateTable
CREATE TABLE "VocabProgress" (
    "studentId" TEXT NOT NULL,
    "vocabId" TEXT NOT NULL,
    "box" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VocabProgress_pkey" PRIMARY KEY ("studentId","vocabId")
);

-- CreateIndex
CREATE INDEX "VocabProgress_vocabId_idx" ON "VocabProgress"("vocabId");

-- AddForeignKey
ALTER TABLE "VocabProgress" ADD CONSTRAINT "VocabProgress_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VocabProgress" ADD CONSTRAINT "VocabProgress_vocabId_fkey" FOREIGN KEY ("vocabId") REFERENCES "VocabItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
