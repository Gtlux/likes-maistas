# Diegimas internete (nemokami planai)

Šis aprašas leidžia įdiegti platformą nuo nulio. Visos paslaugos turi nemokamus planus. Regionas – ES (Frankfurtas), kaip reikalauja D2 DG2.

> Paslaugų sąsajos ir nemokamų planų sąlygos keičiasi. Mygtukų pavadinimai čia nurodyti 2026 m. gruodžio būklės; jei kuris nesutampa, ieškokite artimiausio to paties meniu punkto.

Žymėjimas: **Meniu → Punktas → „Mygtukas“** – ką spausti paslaugos lange.

## Turinys

1. [Ko reikės](#1-ko-reikės)
2. [GitHub](#2-github)
3. [Supabase: duomenų bazė ir nuotraukos](#3-supabase-duomenų-bazė-ir-nuotraukos)
4. [Stripe: mokėjimai ir išmokos](#4-stripe-mokėjimai-ir-išmokos)
5. [Resend: el. laiškai](#5-resend-el-laiškai)
6. [Render: programa](#6-render-programa)
7. [Stripe webhook](#7-stripe-webhook)
8. [Diegimas tik po žalio CI](#8-diegimas-tik-po-žalio-ci)
9. [Administratorius ir demonstraciniai duomenys](#9-administratorius-ir-demonstraciniai-duomenys)
10. [cron-job.org: laiko užduotys](#10-cron-joborg-laiko-užduotys)
11. [Atsarginės kopijos](#11-atsarginės-kopijos)
12. [Patikra](#12-patikra)
13. [Savas domenas ir HTTPS](#13-savas-domenas-ir-https)
14. [Gedimų paieška](#14-gedimų-paieška)

## 1. Ko reikės

| Kam                     | Paslauga                  | Nemokamo plano ypatybės                                                                                  |
| ----------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| Kodas, CI               | GitHub, GitHub Actions    | Privačiai saugyklai – mėnesio minučių limitas                                                            |
| Programa (Docker)       | Render Web Service (Free) | Po ~15 min. be užklausų „užmiega“; cron kas minutę jį palaiko budrų                                      |
| PostgreSQL, nuotraukos  | Supabase (Free)           | Projektas pristabdomas po savaitės be veiklos – cron to neleidžia; kasdienių kopijų nėra (žr. 11 skyrių) |
| Mokėjimai               | Stripe testavimo režimas  | Tikri pinigai nenaudojami                                                                                |
| El. paštas              | Resend (Free)             | Be savo domeno – tik iš `onboarding@resend.dev` ir tik į savo paskyros el. paštą                         |
| Laiko užduotys          | cron-job.org              | Kas minutę                                                                                               |
| Žemėlapis, geokodavimas | OpenStreetMap, Nominatim  | Be registracijos; ≤ 1 užklausa per sekundę, `User-Agent` su kontaktu                                     |

Kompiuteryje: Git, Node.js 22 ir `openssl` (slaptiems raktams generuoti). Vienoje vietoje (pvz. slaptažodžių tvarkyklėje) užsirašinėkite gautas reikšmes – jas vėliau suvesite į Render.

Sugeneruokite du slaptus raktus:

```bash
openssl rand -base64 32   # → AUTH_SECRET
openssl rand -hex 24      # → CRON_SECRET
```

## 2. GitHub

1. Įkelkite kodą į saugyklą, šaka `main`.
2. Saugyklos lange **Actions** patikrinkite, kad paskutinis **CI** darbas žalias (✓). CI paleidžia lint, tipų patikrą, Vitest, Playwright ir Docker atvaizdo surinkimą.
3. Atsarginėms kopijoms (11 skyrius) saugykla turi būti **privati**: **Settings → General → Danger Zone → „Change visibility“**.

## 3. Supabase: duomenų bazė ir nuotraukos

### 3.1. Projektas

1. [supabase.com](https://supabase.com) → **„Start your project“** → prisijunkite su GitHub.
2. **„New project“**:
   - _Name_: `likes-maistas`;
   - _Database Password_: **„Generate a password“** ir užsirašykite;
   - _Region_: **Central EU (Frankfurt)**;
   - **„Create new project“**. Palaukite ~2 min.

### 3.2. Ryšio eilutės

Viršuje spauskite **„Connect“** (arba **Project Settings → Database → Connection string**). Tiesioginis ryšys (_Direct connection_) veikia tik per IPv6, o Render jo nepalaiko, todėl naudojamas _pooler_.

| Kintamasis     | Kuri eilutė                                                                                          | Pavyzdys                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | **Transaction pooler** (6543 prievadas) ir gale pridėti `?pgbouncer=true&connection_limit=1`         | `postgresql://postgres.abcd:SLAPTAZODIS@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL`   | **Session pooler** (5432 prievadas) – migracijoms, administratoriaus kūrimui ir atsarginėms kopijoms | `postgresql://postgres.abcd:SLAPTAZODIS@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`                                   |

`[YOUR-PASSWORD]` eilutėje pakeiskite 3.1 žingsnio slaptažodžiu. Jei slaptažodyje yra `@`, `:` ar `/`, juos užkoduokite (`%40`, `%3A`, `%2F`).

Lentelių kurti nereikia: programa paleidžiama komanda `prisma migrate deploy` ir migracijas pritaiko pati.

### 3.3. Nuotraukų saugykla

1. Kairėje **Storage → „New bucket“**:
   - _Name_: `offer-photos`;
   - įjunkite **„Public bucket“**;
   - **„Save“**.
2. **Storage → Settings → S3 Connection** (arba **Project Settings → Storage**):
   - įsitikinkite, kad **„Enable connection via S3 protocol“** įjungta;
   - nusikopijuokite **Endpoint** → `S3_ENDPOINT` (pvz. `https://abcd.supabase.co/storage/v1/s3`) ir **Region** → `S3_REGION` (pvz. `eu-central-1`).
3. Toje pačioje vietoje **S3 Access Keys → „New access key“** → aprašymas `likes-maistas` → **„Create access key“**:
   - _Access key ID_ → `S3_ACCESS_KEY_ID`;
   - _Secret access key_ → `S3_SECRET_ACCESS_KEY` (rodomas tik kartą).
4. `S3_PUBLIC_URL` = `https://<projekto-ref>.supabase.co/storage/v1/object/public/offer-photos` (projekto ref – ta pati raidžių seka kaip `S3_ENDPOINT` adrese).

## 4. Stripe: mokėjimai ir išmokos

1. [dashboard.stripe.com/register](https://dashboard.stripe.com/register) – sukurkite paskyrą. Šalis – Lietuva (arba kita ES šalis). Visą laiką likite **testavimo režime** (_Test mode_ / _Sandbox_ – jungiklis viršuje dešinėje).
2. **Connect** (kairėje arba per paiešką) → **„Get started“**:
   - pasirinkite _Platform_ / _Marketplace_ modelį;
   - paskyrų tipas – **Express**;
   - užpildykite platformos profilį (**Settings → Connect → Platform profile**) ir prekės ženklą (**Settings → Connect → Branding**: pavadinimas, spalva, piktograma) – be jų Express registracija restoranams neatsidaro.
3. **Developers → API keys** (arba **Workbench → API keys**):
   - _Publishable key_ `pk_test_...` → `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`;
   - _Secret key_ → **„Reveal test key“** `sk_test_...` → `STRIPE_SECRET_KEY`.
4. Webhook kuriamas įdiegus programą – 7 skyriuje.

## 5. El. laiškai: Brevo (be domeno) arba Resend (su domenu)

Render Free blokuoja SMTP prievadus (25, 465, 587), todėl laiškai siunčiami per HTTPS API. Resend be savo domeno siunčia **tik** paskyros savininkui (net `+` priesagos adresai atmetami su 403), todėl be domeno naudokite Brevo (S120).

### 5.1. Brevo (be domeno, nemokamai iki 300 laiškų per dieną)

1. [brevo.com](https://www.brevo.com) → **„Sign up free“** su tuo el. paštu, iš kurio siųsite (pvz. `likesmaistas@gmail.com`).
2. Siuntėjo patvirtinimas: **Settings (krumpliaratis) → Senders, Domains & Dedicated IPs → Senders → „Add sender“**:
   - _From name_: `Likusio maisto platforma`;
   - _From email_: jūsų el. paštas → **„Add sender“** → paspauskite nuorodą Brevo atsiųstame laiške (arba įveskite kodą).
3. API raktas: **Settings → SMTP & API → API Keys → „Generate a new API key“** → pavadinimas `likes-maistas` → nukopijuokite `xkeysib-...` → `BREVO_API_KEY`.
4. Kintamieji:
   ```bash
   EMAIL_PROVIDER=brevo
   BREVO_API_KEY=xkeysib-...
   EMAIL_FROM=Likusio maisto platforma <likesmaistas@gmail.com>
   ```
   `EMAIL_FROM` adresas turi sutapti su patvirtintu siuntėju.
5. Jei Brevo paprašo patvirtinti paskyrą (įmonės informacija, telefono numeris) – užpildykite, kitaip siuntimas gali būti sustabdytas.

Laiškai iš `@gmail.com` siuntėjo per Brevo dažniau patenka į šlamštą – testuojant tikrinkite **Spam** aplanką.

### 5.2. Resend (kai turite domeną)

1. [resend.com](https://resend.com) → **„Sign up“**.
2. **API Keys → „Create API Key“**:
   - _Name_: `likes-maistas`;
   - _Permission_: **Sending access**;
   - **„Add“** → nukopijuokite `re_...` → `RESEND_API_KEY`.
3. **Domains → „Add Domain“**, DNS įrašai pagal Resend nurodymus, tada `EMAIL_PROVIDER=resend`, `EMAIL_FROM=Likęs maistas <info@jusu-domenas.lt>`. Su `onboarding@resend.dev` laiškai pasiekia tik jūsų Resend paskyros el. paštą.

## 6. Render: programa

### 6.1. Paslaugos sukūrimas

1. [render.com](https://render.com) → **„Get Started“** → prisijunkite su GitHub.
2. **„+ New“ → „Web Service“** → **„Git Provider“ → GitHub** → leiskite Render matyti saugyklą (**„Configure account“**, pasirinkite tik šią saugyklą) → pasirinkite ją → **„Connect“**.
3. Laukai:
   - _Name_: `likes-maistas` (adresas bus `https://likes-maistas.onrender.com`; jei vardas užimtas, Render pridės priesagą – adresą matysite paslaugos viršuje);
   - _Language / Runtime_: **Docker** (Render randa `Dockerfile`);
   - _Branch_: `main`;
   - _Region_: **Frankfurt (EU Central)**;
   - _Instance Type_: **Free**.

### 6.2. Aplinkos kintamieji

Tame pačiame lange **Environment Variables** (arba vėliau **Environment → „Edit“**). Galima spausti **„Add from .env“** ir įklijuoti visą sąrašą.

```bash
APP_URL=https://likes-maistas.onrender.com
AUTH_SECRET=<1 skyrius>
CRON_SECRET=<1 skyrius>

DATABASE_URL=<3.2: Transaction pooler + ?pgbouncer=true&connection_limit=1>
DIRECT_URL=<3.2: Session pooler>

COMMISSION_PERCENT=10
RATE_LIMIT_ENABLED=true

PAYMENT_PROVIDER=stripe
STRIPE_SECRET_KEY=sk_test_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_laikinas   # pakeisite 7 skyriuje

EMAIL_PROVIDER=brevo                  # arba resend su savo domenu (5 skyrius)
BREVO_API_KEY=xkeysib-...
EMAIL_FROM=Likusio maisto platforma <jusu@gmail.com>

GEOCODER=nominatim
NOMINATIM_USER_AGENT=likes-maistas/1.0 (jusu@el-pastas.lt)

IMAGE_STORAGE=supabase
S3_ENDPOINT=https://<ref>.supabase.co/storage/v1/s3
S3_REGION=eu-central-1
S3_BUCKET=offer-photos
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_PUBLIC_URL=https://<ref>.supabase.co/storage/v1/object/public/offer-photos
```

Svarbu:

- **`NODE_ENV` nenurodykite** – `Dockerfile` jau nustato `production`. `.env.example` reikšmė `development` skirta tik kūrimui.
- `PORT` nenurodykite – Render jį nustato pats, programa jį skaito.
- `APP_URL` – tikslus Render adresas be `/` gale; iš jo kuriamos nuorodos laiškuose ir Stripe grąžinimo adresai.
- `NOMINATIM_USER_AGENT` turi turėti jūsų kontaktą (Nominatim naudojimo taisyklės).
- Šalis, valiuta, laiko juosta ir kalba (`APP_COUNTRY`, `APP_CURRENCY`, `APP_TIMEZONE`, `APP_LOCALE`) turi numatytąsias Lietuvos reikšmes – nurodyti nebūtina.
- `TEST_DATABASE_URL` ir `LOCAL_UPLOAD_DIR` internete nereikalingi.

### 6.3. Papildomi nustatymai

**„Advanced“** skiltyje (arba vėliau **Settings**):

- _Health Check Path_: `/api/health` (tikrina programą ir DB);
- _Auto-Deploy_: **Off** (diegs GitHub Actions po žalio CI – 8 skyrius).

Spauskite **„Deploy Web Service“**. Pirmas surinkimas trunka 5–10 min. **Logs** lange turi matytis migracijų pritaikymas (`All migrations have been successfully applied` arba, vėlesniais kartais, `No pending migrations to apply`) ir `✓ Ready`. Atidarius adresą rodomas pradžios puslapis.

## 7. Stripe webhook

1. Stripe **Developers → Webhooks** (arba **Workbench → Webhooks**) → **„Add endpoint“** / **„Add destination“**:
   - _Endpoint URL_: `https://likes-maistas.onrender.com/api/webhooks/stripe`;
   - _Events from_: **Your account**;
   - **„Select events“** pažymėkite:
     - `payment_intent.succeeded`,
     - `payment_intent.payment_failed`,
     - `payment_intent.canceled`,
     - `refund.updated`,
     - `charge.refunded`,
     - `account.updated`;
   - **„Add endpoint“**.

   Programa apdoroja `payment_intent.succeeded`, `payment_intent.payment_failed` ir `refund.updated`; kitus įvykius priima (atsako 200) ir praleidžia – jie pažymimi plano reikalaujamam įvykių sąrašui (žr. `docs/sprendimai.md` S110).

2. Endpoint lange **Signing secret → „Reveal“** → `whsec_...`.
3. Render **Environment → „Edit“** → `STRIPE_WEBHOOK_SECRET` = `whsec_...` → **„Save, rebuild, and deploy“**.

## 8. Diegimas tik po žalio CI

1. Render **Settings → Deploy Hook** → nukopijuokite adresą (`https://api.render.com/deploy/srv-...?key=...`). Tai slaptas adresas.
2. GitHub saugykla → **Settings → Secrets and variables → Actions → „New repository secret“**:
   - _Name_: `RENDER_DEPLOY_HOOK`;
   - _Secret_: nukopijuotas adresas;
   - **„Add secret“**.
3. Kaip tai veikia (`.github/workflows/deploy.yml`): kai **CI** darbas `main` šakoje baigiasi sėkmingai, darbas **Diegimas** iškviečia Deploy Hook ir Render surenka naują versiją. Nepavykus CI, diegimas nevyksta. **Actions → Diegimas** matosi kiekvieno diegimo įrašas.

## 9. Administratorius ir demonstraciniai duomenys

Administratorius per sistemą neregistruojamas (R7). Render nemokamas planas neturi terminalo, todėl komanda paleidžiama savo kompiuteryje, prisijungiant prie Supabase per _Session pooler_:

```bash
git clone <saugyklos adresas> likes-maistas && cd likes-maistas
npm install
cp .env.example .env
DATABASE_URL="<DIRECT_URL iš 3.2>" DIRECT_URL="<DIRECT_URL iš 3.2>" \
  npm run create-admin -- --email admin@jusu-domenas.lt --password "IlgasSlaptazodis1"
```

Komandinėje eilutėje nurodyti kintamieji turi pirmenybę prieš `.env` failą.

**Demonstraciniai duomenys** (neprivaloma, tik demonstracijai) įkeliami **prieš** kuriant administratorių – jei DB jau turi vartotojų, `db:seed` nieko nedaro:

```bash
DATABASE_URL="<DIRECT_URL>" DIRECT_URL="<DIRECT_URL>" npm run db:seed:demo
```

Įkėlus demonstracinius duomenis:

- iškart pakeiskite paskyrų slaptažodžius (bendras `Demo12345` yra README faile) arba užblokuokite nereikalingas paskyras – ypač `admin@demo.lt`;
- demonstraciniai restoranai turi netikras išmokų sąskaitas (`acct_fake_...`), todėl išmokos jiems nepavyks, kol restorano darbuotojas **„Restorano duomenys“ → „Susieti kitą Stripe paskyrą“** nesusies Stripe testinės paskyros.

**Pasiūlymai pristatymui.** Esamiems patvirtintiems restoranams su išmokų sąskaita sukuriama po tris pasiūlymus šiandienai ir rytojui (atsiėmimas 18:00–21:00 Vilniaus laiku, nuotraukos – `public/demo/`). Vartotojai ir restoranai nekuriami. Pirmiau galima pažiūrėti, kas bus sukurta (`--dry-run`):

```bash
DATABASE_URL="<DIRECT_URL>" DIRECT_URL="<DIRECT_URL>" npm run db:demo-offers -- --dry-run
```

```bash
DATABASE_URL="<DIRECT_URL>" DIRECT_URL="<DIRECT_URL>" npm run db:demo-offers
```

Kitas laikas ar dienos: `-- --days 0 --from 17:00 --to 22:00`. Tą patį galima padaryti be Node.js: `scripts/demo-offers.sql` turinį įklijuoti į Supabase **SQL Editor** ir spausti **„Run“**. Pakartotinai paleidus jau esantys pasiūlymai nedubliuojami. Pranešimai klientams apie naujus pasiūlymus nesiunčiami.

## 10. cron-job.org: laiko užduotys

1. [cron-job.org](https://cron-job.org) → **„Sign up“** → patvirtinkite el. paštą.
2. **Dashboard → „Create cronjob“**:
   - **Common** skiltis:
     - _Title_: `likes-maistas tick`;
     - _URL_: `https://likes-maistas.onrender.com/api/cron/tick`;
     - _Execution schedule_: **Every 1 minute(s)**;
   - **Advanced** skiltis:
     - _Request method_: **POST**;
     - _Headers_ → **„Add header“**: _Key_ `Authorization`, _Value_ `Bearer <CRON_SECRET>`;
     - _Timeout_: didžiausias leidžiamas (pirmas atsakymas po Render „miego“ gali užtrukti iki minutės);
   - **„Create“**.
3. Po kelių minučių užduoties **History** turi rodyti `200 OK`. Atsakyme matomas kiekvieno žingsnio rezultatas (galiojimo pabaiga, neatsiėmimai, priminimai, grąžinimai, išmokos, laiškų eilė). `401` reiškia neteisingą raktą.

Kas minutę vykdoma užduotis kartu neleidžia Render ir Supabase projektams „užmigti“.

## 11. Atsarginės kopijos

Supabase Free kasdienių kopijų nesaugo (PT2). `.github/workflows/backup.yml` kasdien 01:17 UTC daro `pg_dump` (tik `public` schema) ir saugo kaip GitHub Actions artefaktą 30 dienų. Kopijoje yra asmens duomenų, todėl darbas vykdomas **tik privačioje saugykloje**.

1. GitHub **Settings → Secrets and variables → Actions → „New repository secret“**: _Name_ `BACKUP_DATABASE_URL`, _Secret_ – `DIRECT_URL` (Session pooler).
2. Patikrinkite rankiniu būdu: **Actions → Atsarginė DB kopija → „Run workflow“**. Baigus, darbo lange **Artifacts** matosi `db-kopija-<nr>`.

GitHub išjungia suplanuotus darbus, jei saugykloje 60 dienų nebuvo veiklos – tada **Actions** lange spauskite **„Enable workflow“**.

**Atkūrimas** (iš atsisiųsto ir išarchyvuoto `likes-maistas.dump`; reikia PostgreSQL 17 klientinių įrankių):

```bash
pg_restore --no-owner --no-privileges --clean --if-exists -d "<DIRECT_URL>" likes-maistas.dump
```

`--clean --if-exists` pirmiausia ištrina esamas lenteles, todėl atkuriant į veikiančią DB visi naujesni duomenys bus prarasti.

## 12. Patikra

### 12.1. Automatinė dūmų patikra

Savo kompiuteryje (projekto kataloge):

```bash
npm run smoke -- https://likes-maistas.onrender.com
CRON_SECRET=<CRON_SECRET> npm run smoke -- https://likes-maistas.onrender.com   # su laiko užduotimi
```

Skriptas (`scripts/smoke.mjs`) duomenų nekeičia ir tikrina D01–D08 iš `docs/testavimas/scenarijai.md`: sveikatos patikrą ir DB, pradžios puslapį, PWA failus, HTTPS, prisijungimo reikalavimą, laiko užduoties ir Stripe webhook apsaugą. Visos patikros turi baigtis `✓`.

### 12.2. Rankinė dūmų patikra

Atlikite D09–D16 iš `docs/testavimas/scenarijai.md` („Dūmų scenarijai internete“):

1. Užsiregistruokite restoranu, patvirtinkite el. paštą, administratoriumi patvirtinkite restoraną.
2. Restoranu susiekite Stripe testinę paskyrą (Express registracijoje telefonas `000 000 0000`, SMS kodas `000000`, testiniai banko duomenys iš Stripe pasiūlymų).
3. Paskelbkite pasiūlymą su nuotrauka.
4. Kitoje naršyklėje užsiregistruokite klientu, rezervuokite ir apmokėkite kortele `4242 4242 4242 4242` (bet kokia būsima data, CVC `123`).
5. Restoranu patikrinkite atsiėmimo kodą ir patvirtinkite išdavimą; po minutės Stripe **Connect → paskyra** matosi išmoka.
6. Telefone įdiekite PWA: Android Chrome – **„Įdiegti programėlę“** puslapio apačioje; iPhone Safari – **„Bendrinti“ → „Į pradžios ekraną“**. Išjungus internetą „Mano rezervacijos“ rodo atsiėmimo kodą.

Išsamus Stripe scenarijus (atmesta kortelė, grąžinimas, pakartotinis įvykis) – `docs/testavimas/stripe-rankinis.md`. Rezultatus įrašykite į `docs/testavimas/ataskaita.md`.

## 13. Savas domenas ir HTTPS

HTTPS (DG6) Render suteikia automatiškai `*.onrender.com` adresui. Savam domenui: Render **Settings → Custom Domains → „+ Add Custom Domain“** → DNS įrašas pagal Render nurodymus → sertifikatas išduodamas automatiškai. Pakeitę domeną atnaujinkite `APP_URL`, Stripe webhook adresą ir cron-job.org URL.

## 14. Gedimų paieška

| Požymis                                                       | Priežastis ir sprendimas                                                                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Render žurnale `Neteisingi aplinkos kintamieji` ir jų sąrašas | Trūksta kintamojo arba jo reikšmė netinkama – papildykite **Environment**                                                   |
| `P1001: Can't reach database server`                          | Neteisinga ryšio eilutė arba naudojamas _Direct connection_ (IPv6) – naudokite _pooler_ (3.2)                               |
| `prepared statement "s0" already exists`                      | `DATABASE_URL` gale trūksta `?pgbouncer=true&connection_limit=1`                                                            |
| `/api/health` grąžina 503                                     | DB nepasiekiama arba Supabase projektas pristabdytas – Supabase lange **„Restore project“**                                 |
| Apmokėjus rezervacija lieka „Laukiama apmokėjimo“             | Webhook neveikia: Stripe **Webhooks → endpoint → Event deliveries** – klaida 400 reiškia neteisingą `STRIPE_WEBHOOK_SECRET` |
| Laiškai neateina                                              | Be savo domeno Resend siunčia tik į savo paskyros el. paštą (5 skyrius); **Resend → Emails** matosi klaidos                 |
| Nuotrauka neįkeliama                                          | Patikrinkite `S3_*` reikšmes ir ar „bucket“ viešas                                                                          |
| Neranda adreso registruojant restoraną                        | Nominatim neranda adreso – įrašykite gatvę, numerį ir miestą; patikrinkite `NOMINATIM_USER_AGENT`                           |
| Pirmas puslapio atidarymas trunka ~1 min.                     | Render Free „miegojo“ – patikrinkite, ar cron-job.org užduotis aktyvi                                                       |
