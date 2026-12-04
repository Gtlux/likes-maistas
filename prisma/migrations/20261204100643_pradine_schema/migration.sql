-- CreateEnum
CREATE TYPE "rolė" AS ENUM ('klientas', 'restoranas', 'administratorius');

-- CreateEnum
CREATE TYPE "vartotojo_būsena" AS ENUM ('nepatvirtinta', 'aktyvi', 'užblokuota');

-- CreateEnum
CREATE TYPE "įstaigos_tipas" AS ENUM ('restoranas', 'kavinė', 'kepykla', 'parduotuvė');

-- CreateEnum
CREATE TYPE "reg_būsena" AS ENUM ('laukia_patvirtinimo', 'patvirtintas', 'atmestas', 'neaktyvus');

-- CreateEnum
CREATE TYPE "pasiūlymo_būsena" AS ENUM ('aktyvus', 'išparduotas', 'uždarytas', 'atšauktas', 'pašalintas');

-- CreateEnum
CREATE TYPE "rezervacijos_būsena" AS ENUM ('laukia_apmokėjimo', 'apmokėta', 'įvykdyta', 'atšaukta', 'neatsiimta', 'nepavyko');

-- CreateEnum
CREATE TYPE "mokėjimo_būsena" AS ENUM ('laukiamas', 'sėkmingas', 'nepavykęs', 'grąžinamas', 'grąžinimo_klaida', 'grąžintas');

-- CreateEnum
CREATE TYPE "išmokos_būsena" AS ENUM ('neišmokėta', 'išmokėta');

-- CreateEnum
CREATE TYPE "pranešimo_tipas" AS ENUM ('naujas_pasiūlymas', 'rezervacija_patvirtinta', 'priminimas_atsiimti', 'priminimas_paskelbti', 'rezervacija_atšaukta', 'pasiūlymas_atšauktas', 'pasiūlymas_pašalintas', 'pinigai_grąžinti', 'grąžinimas_nepavyko', 'rezervavimo_draudimas', 'paskyra_užblokuota', 'paskyra_atblokuota', 'nauja_restorano_registracija', 'registracija_patvirtinta', 'registracija_atmesta', 'restoranas_deaktyvuotas');

-- CreateEnum
CREATE TYPE "žetono_paskirtis" AS ENUM ('el_pašto_patvirtinimas', 'slaptažodžio_atkūrimas');

-- CreateTable
CREATE TABLE "vartotojas" (
    "id" SERIAL NOT NULL,
    "vardas" TEXT NOT NULL,
    "el_paštas" TEXT NOT NULL,
    "telefonas" TEXT,
    "slaptažodžio_maiša" TEXT NOT NULL,
    "rolė" "rolė" NOT NULL,
    "būsena" "vartotojo_būsena" NOT NULL DEFAULT 'nepatvirtinta',
    "restorano_id" INTEGER,
    "rezervuoti_draudžiama_iki" TIMESTAMP(3),
    "nesėkmingi_prisijungimai" INTEGER NOT NULL DEFAULT 0,
    "užrakinta_iki" TIMESTAMP(3),
    "žetonas" TEXT,
    "žetono_galiojimas" TIMESTAMP(3),
    "žetono_paskirtis" "žetono_paskirtis",
    "paskutinis_prisijungimas" TIMESTAMP(3),
    "sutikimo_data" TIMESTAMP(3) NOT NULL,
    "sukurta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atnaujinta" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vartotojas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restoranas" (
    "id" SERIAL NOT NULL,
    "pavadinimas" TEXT NOT NULL,
    "įmonės_kodas" TEXT NOT NULL,
    "tipas" "įstaigos_tipas" NOT NULL,
    "adresas" TEXT NOT NULL,
    "platuma" DECIMAL(9,6) NOT NULL,
    "ilguma" DECIMAL(9,6) NOT NULL,
    "telefonas" TEXT NOT NULL,
    "vmvt_numeris" TEXT NOT NULL,
    "aprašymas" TEXT,
    "darbo_laikas" TEXT,
    "priminimo_laikas" TEXT,
    "išmokų_sąskaita" TEXT,
    "reg_būsena" "reg_būsena" NOT NULL DEFAULT 'laukia_patvirtinimo',
    "atmetimo_priežastis" TEXT,
    "sukurta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atnaujinta" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "restoranas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pasiūlymas" (
    "id" SERIAL NOT NULL,
    "restorano_id" INTEGER NOT NULL,
    "pavadinimas" TEXT NOT NULL,
    "aprašymas" TEXT NOT NULL,
    "nuotraukos_url" TEXT,
    "alergenai" TEXT NOT NULL,
    "kiekis" INTEGER NOT NULL,
    "likęs_kiekis" INTEGER NOT NULL,
    "pradinė_kaina" DECIMAL(8,2) NOT NULL,
    "nuolaidos_kaina" DECIMAL(8,2) NOT NULL,
    "atsiėmimo_pradžia" TIMESTAMP(3) NOT NULL,
    "atsiėmimo_pabaiga" TIMESTAMP(3) NOT NULL,
    "būsena" "pasiūlymo_būsena" NOT NULL DEFAULT 'aktyvus',
    "būsenos_laikas" TIMESTAMP(3),
    "priežastis" TEXT,
    "sukurta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atnaujinta" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pasiūlymas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rezervacija" (
    "id" SERIAL NOT NULL,
    "kliento_id" INTEGER NOT NULL,
    "pasiūlymo_id" INTEGER NOT NULL,
    "kiekis" INTEGER NOT NULL,
    "suma" DECIMAL(8,2) NOT NULL,
    "būsena" "rezervacijos_būsena" NOT NULL DEFAULT 'laukia_apmokėjimo',
    "atsiėmimo_kodas" VARCHAR(6),
    "galioja_iki" TIMESTAMP(3) NOT NULL,
    "apmokėjimo_laikas" TIMESTAMP(3),
    "atsiėmimo_laikas" TIMESTAMP(3),
    "atšaukimo_laikas" TIMESTAMP(3),
    "sukurta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rezervacija_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mokėjimas" (
    "id" SERIAL NOT NULL,
    "rezervacijos_id" INTEGER NOT NULL,
    "suma" DECIMAL(8,2) NOT NULL,
    "valiuta" TEXT NOT NULL DEFAULT 'EUR',
    "teikėjo_operacijos_id" TEXT NOT NULL,
    "būsena" "mokėjimo_būsena" NOT NULL DEFAULT 'laukiamas',
    "priežastis" TEXT,
    "komisinis" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "restorano_suma" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "išmokos_būsena" "išmokos_būsena" NOT NULL DEFAULT 'neišmokėta',
    "išmokėjimo_laikas" TIMESTAMP(3),
    "grąžinimo_id" TEXT,
    "grąžinimo_laikas" TIMESTAMP(3),
    "grąžinimo_bandymai" INTEGER NOT NULL DEFAULT 0,
    "sukurta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mokėjimas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pranešimas" (
    "id" SERIAL NOT NULL,
    "gavėjo_id" INTEGER NOT NULL,
    "tipas" "pranešimo_tipas" NOT NULL,
    "tekstas" TEXT NOT NULL,
    "išsiųstas_el_paštu" BOOLEAN NOT NULL DEFAULT false,
    "perskaitytas" BOOLEAN NOT NULL DEFAULT false,
    "el_laiškas_privalomas" BOOLEAN NOT NULL DEFAULT false,
    "nuoroda" TEXT,
    "sukurta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pranešimas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pranešimų_nustatymai" (
    "vartotojo_id" INTEGER NOT NULL,
    "platuma" DECIMAL(9,6),
    "ilguma" DECIMAL(9,6),
    "spindulys_km" INTEGER NOT NULL DEFAULT 3,
    "el_pašto_sutikimas" BOOLEAN NOT NULL DEFAULT false,
    "atnaujinta" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pranešimų_nustatymai_pkey" PRIMARY KEY ("vartotojo_id")
);

-- CreateTable
CREATE TABLE "veiksmų_žurnalas" (
    "id" SERIAL NOT NULL,
    "vartotojo_id" INTEGER,
    "veiksmas" TEXT NOT NULL,
    "objekto_tipas" TEXT NOT NULL,
    "objekto_id" TEXT NOT NULL,
    "duomenys" JSONB,
    "laikas" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "veiksmų_žurnalas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vartotojas_el_paštas_key" ON "vartotojas"("el_paštas");

-- CreateIndex
CREATE UNIQUE INDEX "vartotojas_restorano_id_key" ON "vartotojas"("restorano_id");

-- CreateIndex
CREATE UNIQUE INDEX "vartotojas_žetonas_key" ON "vartotojas"("žetonas");

-- CreateIndex
CREATE INDEX "restoranas_platuma_ilguma_idx" ON "restoranas"("platuma", "ilguma");

-- CreateIndex
CREATE INDEX "pasiūlymas_būsena_atsiėmimo_pabaiga_idx" ON "pasiūlymas"("būsena", "atsiėmimo_pabaiga");

-- CreateIndex
CREATE INDEX "pasiūlymas_restorano_id_idx" ON "pasiūlymas"("restorano_id");

-- CreateIndex
CREATE INDEX "rezervacija_kliento_id_idx" ON "rezervacija"("kliento_id");

-- CreateIndex
CREATE INDEX "rezervacija_pasiūlymo_id_idx" ON "rezervacija"("pasiūlymo_id");

-- CreateIndex
CREATE INDEX "rezervacija_būsena_galioja_iki_idx" ON "rezervacija"("būsena", "galioja_iki");

-- CreateIndex
CREATE UNIQUE INDEX "mokėjimas_rezervacijos_id_key" ON "mokėjimas"("rezervacijos_id");

-- CreateIndex
CREATE UNIQUE INDEX "mokėjimas_teikėjo_operacijos_id_key" ON "mokėjimas"("teikėjo_operacijos_id");

-- CreateIndex
CREATE UNIQUE INDEX "mokėjimas_grąžinimo_id_key" ON "mokėjimas"("grąžinimo_id");

-- CreateIndex
CREATE INDEX "mokėjimas_būsena_idx" ON "mokėjimas"("būsena");

-- CreateIndex
CREATE INDEX "pranešimas_gavėjo_id_perskaitytas_idx" ON "pranešimas"("gavėjo_id", "perskaitytas");

-- CreateIndex
CREATE INDEX "pranešimas_el_laiškas_privalomas_išsiųstas_el_paštu_idx" ON "pranešimas"("el_laiškas_privalomas", "išsiųstas_el_paštu");

-- CreateIndex
CREATE INDEX "veiksmų_žurnalas_objekto_tipas_objekto_id_idx" ON "veiksmų_žurnalas"("objekto_tipas", "objekto_id");

-- AddForeignKey
ALTER TABLE "vartotojas" ADD CONSTRAINT "vartotojas_restorano_id_fkey" FOREIGN KEY ("restorano_id") REFERENCES "restoranas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pasiūlymas" ADD CONSTRAINT "pasiūlymas_restorano_id_fkey" FOREIGN KEY ("restorano_id") REFERENCES "restoranas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rezervacija" ADD CONSTRAINT "rezervacija_kliento_id_fkey" FOREIGN KEY ("kliento_id") REFERENCES "vartotojas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rezervacija" ADD CONSTRAINT "rezervacija_pasiūlymo_id_fkey" FOREIGN KEY ("pasiūlymo_id") REFERENCES "pasiūlymas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mokėjimas" ADD CONSTRAINT "mokėjimas_rezervacijos_id_fkey" FOREIGN KEY ("rezervacijos_id") REFERENCES "rezervacija"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pranešimas" ADD CONSTRAINT "pranešimas_gavėjo_id_fkey" FOREIGN KEY ("gavėjo_id") REFERENCES "vartotojas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pranešimų_nustatymai" ADD CONSTRAINT "pranešimų_nustatymai_vartotojo_id_fkey" FOREIGN KEY ("vartotojo_id") REFERENCES "vartotojas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "veiksmų_žurnalas" ADD CONSTRAINT "veiksmų_žurnalas_vartotojo_id_fkey" FOREIGN KEY ("vartotojo_id") REFERENCES "vartotojas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
