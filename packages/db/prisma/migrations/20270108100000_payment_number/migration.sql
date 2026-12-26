-- Chek raqami: eski to'lovlar yozilgan tartibida raqamlanadi, yangilari davom etadi
CREATE SEQUENCE "Payment_number_seq" AS INTEGER;
ALTER TABLE "Payment" ADD COLUMN "number" INTEGER;
UPDATE "Payment" p SET "number" = r.n
FROM (SELECT id, row_number() OVER (ORDER BY "createdAt", id) AS n FROM "Payment") r
WHERE r.id = p.id;
SELECT setval('"Payment_number_seq"', (SELECT count(*) FROM "Payment") + 1, false);
ALTER TABLE "Payment" ALTER COLUMN "number" SET DEFAULT nextval('"Payment_number_seq"'), ALTER COLUMN "number" SET NOT NULL;
ALTER SEQUENCE "Payment_number_seq" OWNED BY "Payment"."number";
CREATE UNIQUE INDEX "Payment_number_key" ON "Payment"("number");
