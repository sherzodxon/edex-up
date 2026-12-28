CREATE TYPE "MemberStatus" AS ENUM ('PENDING', 'ACTIVE', 'FROZEN');
ALTER TYPE "GroupStatus" ADD VALUE 'FROZEN' BEFORE 'FINISHED';
ALTER TYPE "ChargeKind" ADD VALUE 'FROZEN';

ALTER TABLE "GroupStudent" ADD COLUMN "status" "MemberStatus" NOT NULL DEFAULT 'PENDING', ADD COLUMN "activatedAt" DATE;

CREATE TABLE "Freeze" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "studentId" TEXT,
    "fromDate" DATE NOT NULL,
    "toDate" DATE,
    "reason" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Freeze_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Freeze_groupId_idx" ON "Freeze"("groupId");
CREATE INDEX "Freeze_studentId_idx" ON "Freeze"("studentId");
ALTER TABLE "Freeze" ADD CONSTRAINT "Freeze_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Freeze" ADD CONSTRAINT "Freeze_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Freeze" ADD CONSTRAINT "Freeze_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Avvaldan o'qiyotganlar faol bo'lib qoladi: to'lovi qo'shilgan kunidan (Tashkent) hisoblangan edi
UPDATE "GroupStudent" SET "status" = 'ACTIVE', "activatedAt" = ("joinedAt" + interval '5 hours')::date;

-- Holati «Muzlatilgan» o'quvchilar: endi muzlatish guruh ichida, sababi bilan. Ularga oylik yozilmagan edi — shundayligicha qoladi
INSERT INTO "Freeze" ("id", "groupId", "studentId", "fromDate", "reason")
SELECT gen_random_uuid()::text, gs."groupId", gs."studentId", (gs."joinedAt" + interval '5 hours')::date, 'Avval muzlatilgan'
FROM "GroupStudent" gs JOIN "StudentProfile" p ON p."userId" = gs."studentId" AND p.status = 'FROZEN' WHERE gs."leftAt" IS NULL;
UPDATE "GroupStudent" gs SET "status" = 'FROZEN' FROM "StudentProfile" p WHERE p."userId" = gs."studentId" AND p.status = 'FROZEN' AND gs."leftAt" IS NULL;
