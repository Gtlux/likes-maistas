-- CreateTable
CREATE TABLE "užklausų_ribojimas" (
    "raktas" TEXT NOT NULL,
    "kiekis" INTEGER NOT NULL DEFAULT 0,
    "lango_pradžia" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "užklausų_ribojimas_pkey" PRIMARY KEY ("raktas")
);

-- CreateTable
CREATE TABLE "bandomieji_laiškai" (
    "id" SERIAL NOT NULL,
    "gavėjas" TEXT NOT NULL,
    "tema" TEXT NOT NULL,
    "tekstas" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "sukurta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bandomieji_laiškai_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bandomieji_laiškai_gavėjas_idx" ON "bandomieji_laiškai"("gavėjas");
