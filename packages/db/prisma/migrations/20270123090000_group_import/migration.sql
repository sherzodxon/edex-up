-- Ishlab turgan guruhni kiritish: tizimga o'tgan sana va boshlang'ich qoldiq
ALTER TYPE "ChargeKind" ADD VALUE 'OPENING';
ALTER TABLE "Group" ADD COLUMN "importedFrom" DATE;
