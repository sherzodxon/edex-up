-- Hayit sanalari har yili o'zgaradi — direktor kiritadi (null — ko'rsatilmaydi)
ALTER TABLE "BranchSettings" ADD COLUMN "ramazonDate" DATE,
  ADD COLUMN "qurbonDate" DATE;
