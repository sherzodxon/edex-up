-- AlterTable
ALTER TABLE "ShopItem" ADD COLUMN     "imageFileId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "ShopItem_imageFileId_key" ON "ShopItem"("imageFileId");

-- AddForeignKey
ALTER TABLE "ShopItem" ADD CONSTRAINT "ShopItem_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

