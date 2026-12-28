-- Kursga faqat Foundation'dan o'tganlar qo'shiladi (null — shart yo'q)
ALTER TABLE "Course" ADD COLUMN "foundationTrack" "FoundationSection";

-- Guruhsiz imtihon: guruh o'rniga bitta o'quvchi va savollar olinadigan kurs
ALTER TABLE "FoundationExam" ALTER COLUMN "groupId" DROP NOT NULL,
  ADD COLUMN "studentId" TEXT,
  ADD COLUMN "courseId" TEXT;

CREATE UNIQUE INDEX "FoundationExam_studentId_key" ON "FoundationExam"("studentId");

ALTER TABLE "FoundationExam" ADD CONSTRAINT "FoundationExam_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FoundationExam" ADD CONSTRAINT "FoundationExam_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
