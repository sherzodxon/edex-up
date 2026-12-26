-- CreateTable
CREATE TABLE "AdminProfile" (
    "userId" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "AdminProfile_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "AdminProfile" ADD CONSTRAINT "AdminProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hozirgi adminlarning hammasi direktor bo'lib qoladi
INSERT INTO "AdminProfile" ("userId", "position") SELECT id, 'DIRECTOR' FROM "User" WHERE role = 'ADMIN';
