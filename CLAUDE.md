# CLAUDE.md – Likusio maisto pardavimo platforma

Projekto planas: `docs/PLANAS.md` (etapai – 6 skyrius). Projektavimo dokumentai: `docs/D2.docx` (reikalavimai), `docs/D3.docx` (projektavimas), maketai – `docs/maketai/`. Jei planas ir D3 nesutampa, teisingas D3. Priimti sprendimai – `docs/sprendimai.md`.

## Bendros taisyklės

- **Kalba:** programos kodas (Prisma modeliai, kintamieji, funkcijos) – anglų kalba. **DB lentelių, stulpelių ir enum reikšmių pavadinimai – lietuvių kalba, tiksliai kaip D3 ER modelyje** (`@@map` / `@map`, žr. `docs/PLANAS.md` 3 skyrių). Vartotojo sąsaja, pranešimai, el. laiškai ir dokumentacija – lietuvių kalba (D2 KR1, KR4).
- **Tekstai:** visi sąsajos tekstai – `src/messages/lt.json` (`next-intl`), kad vėliau būtų galima pridėti kitą kalbą (KR2). Komponentuose tekstų „kietai“ nerašyti.
- **Formatai:** datos `2026-11-08`, laikas `18:30`, kaina `3,50 €` (`src/lib/format.ts`). Laiko juosta `Europe/Vilnius`, DB saugoma UTC (KR3). Šalis, valiuta, laiko juosta ir kalba – konfigūracijoje (`src/lib/config.ts`, TR2).
- **Moduliai:** kodas skirstomas pagal esybes: `users`, `restaurants`, `offers`, `reservations`, `payments`, `notifications`, `admin` (PP2). Verslo logika – `src/server/<modulis>/service.ts`, ne komponentuose.
- **Tikrinimas:** kiekvienas serverio veiksmas tikrina rolę ir ar duomenys priklauso vartotojui (SR3). Įvestis tikrinama Zod schemomis ir naršyklėje, ir serveryje (PR6).
- **Transakcijos:** veiksmai, keičiantys kelias lenteles (rezervavimas, atšaukimas, grąžinimas, išmoka), vykdomi vienoje transakcijoje (DB5).
- **Trynimas:** pasiūlymai, rezervacijos ir mokėjimai niekada fiziškai netrinami – keičiama jų būsena (DB4).
- **Išorinės paslaugos:** Stripe, el. paštas, geokodavimas ir nuotraukų saugykla pasiekiamos per sąsajas (interfaces). Kiekviena turi `fake` realizaciją, pasirenkamą aplinkos kintamuoju (`PAYMENT_PROVIDER`, `EMAIL_PROVIDER`, `GEOCODER`, `IMAGE_STORAGE`).
- **Paslaptys:** jokių raktų kode. Visi nustatymai – per aplinkos kintamuosius, sąrašas su pavyzdžiais – `.env.example` (DG7, SR8). Naujas kintamasis įtraukiamas ir į `src/lib/config.ts`, ir į `.env.example`.
- **Gryna SQL:** jei naudojamas `$queryRaw`, pavadinimai su lietuviškomis raidėmis rašomi kabutėse, pvz. `"pasiūlymas"."likęs_kiekis"`.
- **Etapo pabaiga:** paleidžiami `npm run lint`, `npm run typecheck` ir `npm test` – turi praeiti. Atnaujinamas `README.md`.
- **Nauji dalykai:** jokių funkcijų, kurių nėra plane. Jei kas neaišku – paprasčiausias D3 atitinkantis sprendimas, aprašomas `docs/sprendimai.md`.

## Komandos

```bash
npm run dev            # kūrimo serveris (reikia DATABASE_URL)
npm run lint           # ESLint
npm run typecheck      # tsc --noEmit
npm test               # Vitest (unit + integraciniai, naudoja TEST_DATABASE_URL)
npm run test:e2e       # Playwright
npm run db:migrate     # prisma migrate dev
npm run db:seed        # demonstraciniai duomenys
docker compose up      # programa + PostgreSQL
```

## Struktūra

- `prisma/schema.prisma` – duomenų modelis (lietuviški DB pavadinimai).
- `src/app/(klientas)/` – kliento langai su viršutiniu meniu; `src/app/restoranas/`, `src/app/admin/` – su šoniniu meniu.
- `src/server/<modulis>/` – verslo logika; `src/lib/` – bendri įrankiai (config, db, format).
- `tests/unit`, `tests/integration` – Vitest; `e2e/` – Playwright.
