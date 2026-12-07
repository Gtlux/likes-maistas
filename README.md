# Likusio maisto pardavimo platforma

Interneto platforma, kurioje restoranai, kavinės, kepyklos ir parduotuvės parduoda likusį maistą su nuolaida, o klientai jį randa žemėlapyje, rezervuoja, apmoka ir atsiima su kodu. Projektas kuriamas pagal `docs/PLANAS.md` ir komandos dokumentus D2 (reikalavimai) bei D3 (projektavimas).

**Būsena:** atlikti visi plano etapai (1–11). Internete sistema diegiama nemokamuose planuose (Render, Supabase, Stripe testavimo režimas, Brevo arba Resend, cron-job.org) pagal [`docs/diegimas.md`](docs/diegimas.md).

**Pagrindinės funkcijos:** klientai ieško pasiūlymų sąraše ir žemėlapyje, rezervuoja, apmoka Stripe, gauna atsiėmimo kodą ir pranešimus; restoranai skelbia pasiūlymus, tikrina kodus, mato dienos suvestinę ir gauna išmokas (atėmus komisinį); administratorius tvirtina restoranus, šalina pasiūlymus ir blokuoja paskyras. Programą galima įsidiegti telefone (PWA).

## Technologijos

TypeScript, Node.js 22, Next.js 15 (App Router), Tailwind CSS, shadcn/ui, next-intl, PostgreSQL 16, Prisma, Zod, Vitest, Playwright, Docker Compose, GitHub Actions.

## Paleidimas vietoje

Reikia: Node.js 22 ir Docker (arba vietinio PostgreSQL 16).

```bash
cp .env.example .env          # numatytai PAYMENT_PROVIDER=fake, EMAIL_PROVIDER=fake, GEOCODER=fake
docker compose up --build     # programa http://localhost:3000 ir PostgreSQL
```

Be Docker programai (DB per Docker):

```bash
docker compose up db -d
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

Demonstracinės paskyros (slaptažodis `Demo12345`): `admin@demo.lt` (administratorius), `kepykla@demo.lt`, `kavine@demo.lt`, `restoranas@demo.lt` (restoranai; „Upė“ dar be išmokų sąskaitos), `parduotuve@demo.lt` (registracija laukia patvirtinimo), `jonas@demo.lt`, `ona@demo.lt` (klientai). `npm run db:seed -- --reset` išvalo DB ir įkelia duomenis iš naujo. `npm run db:demo-offers` esamiems restoranams prideda pasiūlymų šiandienai ir rytojui 18:00–21:00 (žr. `docs/diegimas.md` 9 skyrių).

## Aplinkos kintamieji

Visi kintamieji su paaiškinimais – `.env.example`. Jie tikrinami `src/lib/config.ts` (Zod). Svarbiausi:

| Kintamasis                                                        | Paskirtis                                                 |
| ----------------------------------------------------------------- | --------------------------------------------------------- |
| `DATABASE_URL`, `DIRECT_URL`                                      | PostgreSQL ryšys (programai ir migracijoms)               |
| `TEST_DATABASE_URL`                                               | Atskira DB integraciniams testams                         |
| `AUTH_SECRET`, `CRON_SECRET`                                      | Sesijų ir laiko užduočių slapti raktai                    |
| `COMMISSION_PERCENT`                                              | Platformos komisinis, numatytai 10                        |
| `PAYMENT_PROVIDER`, `EMAIL_PROVIDER`, `GEOCODER`, `IMAGE_STORAGE` | Išorinių paslaugų realizacija (`fake`/`local` arba tikra) |
| `APP_COUNTRY`, `APP_CURRENCY`, `APP_TIMEZONE`, `APP_LOCALE`       | Šalis, valiuta, laiko juosta, kalba                       |
| `APP_DEFAULT_LAT`, `APP_DEFAULT_LNG`                              | Paieškos vieta, kai kliento vieta nežinoma                |
| `LOCAL_UPLOAD_DIR`; `S3_*`                                        | Nuotraukos: vietinis katalogas arba Supabase Storage (S3) |

## Paskyros

- Klientas registruojasi `/registracija`, patvirtina el. paštą nuoroda iš laiško, prisijungia `/prisijungti`.
- Su `EMAIL_PROVIDER=fake` laiškai įrašomi į DB lentelę `bandomieji_laiškai` ir išvedami į serverio konsolę – patvirtinimo ar atkūrimo nuorodą galima nukopijuoti iš ten.
- Administratorius per sistemą neregistruojamas:

```bash
npm run create-admin -- --email admin@pvz.lt --password "IlgasSlaptazodis1"
```

## Restoranai

- Restoranas registruojasi `/registracija/restoranas`, patvirtina el. paštą; tik tada registraciją mato administratorius (`/admin/restoranai`) ir gauna pranešimą.
- Administratorius patvirtina arba atmeta su priežastimi; restoranui siunčiamas laiškas. Atmestas restoranas gali registruotis iš naujo tuo pačiu el. paštu.
- Patvirtintas restoranas `/restoranas/duomenys` keičia duomenis ir spaudžia „Susieti Stripe paskyrą“. Su `PAYMENT_PROVIDER=fake` sąskaita susiejama iškart, su `stripe` – per Stripe Connect Express onboarding.
- Adresai geokoduojami: `GEOCODER=fake` (pastovios koordinatės Vilniuje) arba `nominatim` (reikia `NOMINATIM_USER_AGENT` su kontaktu).

## Pasiūlymai ir paieška

- Restoranas su susieta išmokų sąskaita `/restoranas/pasiulymai` skelbia pasiūlymus („+ Naujas pasiūlymas“): forma su peržiūra, kaip matys klientai, alergenais ir nuotrauka (JPG/PNG/WebP iki 5 MB, sumažinama iki ≤ 1 MB WebP).
- Pasiūlymą galima redaguoti, kol jis aktyvus ar išparduotas; jei jau rezervuota – kainos ir atsiėmimo laikas užrakinami. Atšaukiama nurodžius priežastį.
- Pasibaigus atsiėmimo laikui pasiūlymas uždaromas automatiškai.
- Pradžios puslapis `/` – paieška (matoma ir svečiams): adresas arba „Mano vieta“, spindulys, kaina, atsiėmimo diena; rezultatai rikiuojami pagal atstumą, rodomi sąraše ir OpenStreetMap žemėlapyje. Jei žemėlapis nepasiekiamas – rodomas tik sąrašas.
- Pasiūlymo langas `/pasiulymai/<id>`; svečias, spaudžiantis „Rezervuoti ir apmokėti“, nukreipiamas prisijungti.
- Nuotraukos: `IMAGE_STORAGE=local` – kataloge `uploads/` (pateikiamos per `/api/nuotraukos/…`), `supabase` – viešame Supabase Storage „bucket“ (`S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_PUBLIC_URL`).

## Rezervavimas ir mokėjimai

- Klientas pasirenka kiekį ir spaudžia „Rezervuoti ir apmokėti“ – rezervacija galioja 10 min. Apmokėjimo lange `/rezervacijos/<id>/apmoketi` rodomas laikmatis, santrauka ir mokėjimo forma; apmokėjus – 6 simbolių atsiėmimo kodas (taip pat el. laiške ir „Mano rezervacijose“).
- Mokėjimo rezultatas priimamas tik iš webhook `POST /api/webhooks/stripe` (parašas tikrinamas, tas pats įvykis apdorojamas kartą).
- `PAYMENT_PROVIDER=fake`: rodoma testinė kortelės forma, kortelė `4000 0000 0000 0002` atmetama, kitos – sėkmingos (maršrutas `/api/test/mokejimai` veikia tik šiame režime).
- `PAYMENT_PROVIDER=stripe`: Stripe Payment Element (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`). Vietoje webhook persiunčiamas `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.
- „Mano rezervacijos“ `/rezervacijos`: kodas, atšaukimas iki atsiėmimo pradžios (visa suma grąžinama). Restoranui atšaukus pasiūlymą apmokėtos rezervacijos atšaukiamos ir pinigai grąžinami, klientai informuojami.

## Atsiėmimas, suvestinė ir išmokos

- „Kodo patikrinimas“ `/restoranas/atsiemimas`: darbuotojas įveda kliento kodą (didžiosios/mažosios raidės ir tarpai nesvarbu), mato klientą, telefoną, patiekalą, kiekį ir sumą, spaudžia „Patvirtinti išdavimą“. Šalia – šiandienos rezervacijos. Svetimo restorano, atšauktas, panaudotas ar pasibaigusio laiko kodas – klaida.
- Pasibaigus atsiėmimo laikui neatsiimta rezervacija tampa „Neatsiimta“, pinigai negrąžinami. Klientui per 30 d. neatsiėmus 3 kartus – 7 d. draudimas rezervuoti (pranešimas ir laiškas).
- Išmoka restoranui (Stripe Transfer į susietą sąskaitą) vykdoma iškart po išdavimo arba neatsiėmimo: `komisinis = suma × COMMISSION_PERCENT / 100` (apvalinama iki cento, numatyta 10 %), restoranui – likusi suma. Nepavykusi išmoka kartojama vėliau.
- „Dienos suvestinė“ `/restoranas/suvestine?data=2026-11-21`: parduotos, atsiimtos, neatsiimtos ir atšauktos porcijos, pajamos (įvykdytų ir neatsiimtų rezervacijų suma), pasiūlymų ir rezervacijų lentelės.
- Neatsiėmimai ir išmokos tikrinami laiko užduotyje ir papildomai atidarant šiuos langus, „Mano rezervacijas“ ir rezervuojant.

## Pranešimai ir laiko užduotys

- Pranešimai `/pranesimai` (restoranui `/restoranas/pranesimai`, administratoriui `/admin/pranesimai`): meniu rodo neperskaitytų skaičių, atidarytas pranešimas pažymimas perskaitytu ir atveria susijusį langą, yra „Pažymėti visus kaip perskaitytus“.
- Klientas „Paskyroje“ nustato pranešimų vietą (adresas arba „Naudoti mano vietą“, saugoma tik pažymėjus sutikimą), spindulį 1–20 km ir sutikimą gauti laiškus apie naujus pasiūlymus. Paskelbus pasiūlymą, pranešimas sukuriamas klientams, kurių spindulyje yra restoranas.
- El. laiškai kuriami su `react-email` (`src/server/notifications/templates.tsx`). Rezervacijų, mokėjimų, paskyros ir registracijos laiškai siunčiami visada, apie naujus pasiūlymus – tik su sutikimu.
- Laiko užduotys: `POST /api/cron/tick` su antrašte `Authorization: Bearer $CRON_SECRET` (kitaip – 401), kviečiama kas minutę. Žingsniai: neapmokėtos rezervacijos, pasiūlymų uždarymas, neatsiėmimai, išmokos, grąžinimų pakartojimai (kas 15 min., po 3 – administratoriui), priminimai (klientui 30 min. iki atsiėmimo, restoranui – nustatytu laiku), laiškų eilė, kartą per parą po 03:00 – neaktyvūs restoranai (12 mėn. be veiklos; prisijungus vėl aktyvūs).
- `docker compose up` paleidžia ir `cron` paslaugą, kuri užduotį kviečia kas minutę. Be Docker užduotį galima iškviesti ranka:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/tick
```

## Administratorius

- Administratorius sukuriamas komanda `npm run create-admin -- --email ... --password ...` (žr. aukščiau).
- „Pasiūlymai“ `/admin/pasiulymai`: paieška pagal pavadinimą ar restoraną; aktyvų ar išparduotą pasiūlymą galima pašalinti nurodžius priežastį. Patvirtinimo lange parodoma, kiek rezervacijų bus atšaukta; klientams grąžinami pinigai, informuojami klientai ir restoranas.
- „Vartotojai“ `/admin/vartotojai`: paieška pagal vardą ar el. paštą, filtrai „Visi“, „Klientai“, „Restoranai“, „Užblokuoti“. Aktyvią paskyrą galima užblokuoti, užblokuotą – atblokuoti (priežastis privaloma, vartotojui siunčiamas laiškas). Užblokuoto kliento apmokėtos rezervacijos galioja, atblokavus rezervavimo draudimas lieka. Administratorių ir ištrintų paskyrų blokuoti negalima.
- „Nepavykę grąžinimai“ `/admin/grazinimai`: grąžinimai, kurių nepavyko atlikti po 3 pakartojimų, su Stripe operacijos ID – juos reikia sutvarkyti rankiniu būdu. Meniu rodo jų skaičių.
- Visi administratoriaus veiksmai įrašomi į veiksmų žurnalą (`veiksmų_žurnalas`).

## PWA

- Programą galima įsidiegti telefone ar kompiuteryje: mygtukas „Įdiegti programėlę“ (Chrome, Edge) arba instrukcija iPhone / iPad Safari naršyklėje.
- Service worker (`src/app/sw.ts`, `@serwist/next`) surenkamas tik `npm run build` metu; `npm run dev` jo neregistruoja.
- Be interneto: vieši puslapiai rodomi iš paskutinės kopijos, kiti – puslapis `/offline` su paskutiniais apmokėtų rezervacijų atsiėmimo kodais (saugomi naršyklėje, išvalomi atsijungus). API ir asmeniniai puslapiai nekešuojami.
- Smulkiau – `docs/pwa.md`. Piktogramos perkuriamos `node scripts/generate-icons.mjs`.

## Testai ir kokybė

```bash
npm run lint
npm run typecheck
npm test                      # Vitest: unit ir integraciniai (naudoja TEST_DATABASE_URL)
npm run test:coverage         # tas pats su padengimu; src/server/** turi būti ≥ 80 %
npm run build && CI=1 npm run test:e2e   # Playwright (kompiuterio ir 360 px projektai)
```

Integraciniams testams sukurkite testinę DB ir pritaikykite migracijas:

```bash
DATABASE_URL=postgresql://likes:likes@localhost:5432/likes_maistas_test DIRECT_URL=postgresql://likes:likes@localhost:5432/likes_maistas_test npx prisma migrate deploy
```

Docker Compose testinę DB `likes_maistas_test` sukuria automatiškai (`docker/init-test-db.sql`). Pirmą kartą Playwright naršyklę įdiekite `npx playwright install chromium`.

Testavimo scenarijai (TS01–TS49 su panaudos atvejais, žingsniais ir testų failais) – `docs/testavimas/scenarijai.md`, rezultatai ir padengimas – `docs/testavimas/ataskaita.md`, rankinis Stripe testavimo režimo scenarijus – `docs/testavimas/stripe-rankinis.md`, galutinė peržiūra pagal D2, D3 ir maketus bei žinomi trūkumai – `docs/testavimas/perziura.md`. Testų pavadinimai prasideda scenarijaus ID (pvz. `TS17 ...`).

## Struktūra

- `prisma/schema.prisma` – duomenų modelis; DB lentelės, stulpeliai ir enum reikšmės lietuviški (D3 ER).
- `src/app/(klientas)/` – kliento langai su viršutiniu meniu; `src/app/restoranas/`, `src/app/admin/` – su šoniniu meniu.
- `src/server/<modulis>/` – verslo logika; `src/lib/` – konfigūracija, DB, formatai.
- `src/messages/lt.json` – visi sąsajos tekstai.
- `tests/` – Vitest, `e2e/` – Playwright.
- `docs/` – planas, D1–D4 (D4 – prototipas, testavimas ir diegimas), maketai, priimti sprendimai (`docs/sprendimai.md`), PWA (`docs/pwa.md`), testavimas (`docs/testavimas/`).

## Diegimas

Žingsnis po žingsnio – [`docs/diegimas.md`](docs/diegimas.md): Supabase (DB ir nuotraukos), Stripe (testavimo režimas, Connect), Brevo / Resend (el. laiškai), Render (Docker, Frankfurtas), cron-job.org, atsarginės kopijos ir patikra.

- **CI** (`.github/workflows/ci.yml`): lint, tipai, Vitest, Playwright, Docker atvaizdas – kiekvienam `main` pakeitimui ir PR.
- **Diegimas** (`.github/workflows/deploy.yml`): po žalio CI `main` šakoje iškviečia Render Deploy Hook (paslaptis `RENDER_DEPLOY_HOOK`).
- **Atsarginė kopija** (`.github/workflows/backup.yml`): kasdien `pg_dump`, artefaktas saugomas 30 dienų, tik privačioje saugykloje (paslaptis `BACKUP_DATABASE_URL`).
- **Dūmų patikra** po diegimo: `npm run smoke -- https://<programa>.onrender.com` (duomenų nekeičia; su `CRON_SECRET=...` tikrina ir laiko užduotį).
- Migracijos pritaikomos automatiškai paleidžiant konteinerį (`prisma migrate deploy`).
