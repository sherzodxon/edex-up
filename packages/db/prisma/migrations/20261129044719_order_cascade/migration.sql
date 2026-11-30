-- DropForeignKey
ALTER TABLE "ShopOrder" DROP CONSTRAINT "ShopOrder_coinTxId_fkey";

-- AddForeignKey
ALTER TABLE "ShopOrder" ADD CONSTRAINT "ShopOrder_coinTxId_fkey" FOREIGN KEY ("coinTxId") REFERENCES "CoinTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
