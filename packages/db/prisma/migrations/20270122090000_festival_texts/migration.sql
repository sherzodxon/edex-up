-- Bayram tabrigi matni: direktor o'zgartirgani (yozuv yo'q — standart matn)
CREATE TABLE "FestivalText" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FestivalText_pkey" PRIMARY KEY ("id")
);
