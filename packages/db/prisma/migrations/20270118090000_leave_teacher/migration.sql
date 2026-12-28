ALTER TABLE "StudentLeave" ADD COLUMN "teacherId" TEXT;

ALTER TABLE "StudentLeave" ADD CONSTRAINT "StudentLeave_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- eski yozuvlarda ustoz saqlanmagan: guruhning hozirgi ustozi olinadi
UPDATE "StudentLeave" l SET "teacherId" = g."teacherId" FROM "Group" g WHERE g.id = l."groupId";
