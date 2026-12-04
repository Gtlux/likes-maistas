# Likusio maisto pardavimo platforma – realizavimo planas Claude Code

Šis failas skirtas Claude Code. Jame aprašyta, ką ir kokia tvarka sukurti, kokios taisyklės galioja ir kaip sistemą išbandyti bei įdiegti nemokamai. Planas paremtas komandos dokumentais D2 (reikalavimų specifikacija) ir D3 (projektavimas). Jei planas ir D3 kada nors nesutaptų, teisingas yra D3.

---

## 0. Kaip naudoti šį planą (žmogui)

1. Paprasčiausia: išarchyvuokite `realizavimo_paketas.zip` į naujos saugyklos šaknį (jame jau yra `docs/PLANAS.md` ir `docs/maketai/`), tada pereikite prie 3 žingsnio. Arba rankiniu būdu:
   Sukurkite tuščią GitHub saugyklą, pvz. `likes-maistas`, ir ją atsisiųskite (`git clone`).
2. Į saugyklą nukopijuokite:
   - šį failą kaip `docs/PLANAS.md`;
   - aplanką `maketai/` kaip `docs/maketai/` (15 PNG paveikslų su visais D3 langų maketais);
   - neprivaloma: D2 ir D3 `.docx` į `docs/`.
3. Saugyklos aplanke paleiskite Claude Code ir parašykite:
   > Perskaityk `docs/PLANAS.md`. Sukurk `CLAUDE.md` pagal 1 skyrių ir atlik 1 etapą. Baigęs paleisk testus ir sustok.
4. Po kiekvieno etapo patikrinkite rezultatą, padarykite commit ir rašykite:
   > Atlik kitą etapą iš `docs/PLANAS.md`.
5. Etapai suplanuoti taip, kad po kiekvieno sistema pasileistų ir testai praeitų.

---

## 1. Bendros taisyklės Claude Code (perkelti į `CLAUDE.md`)

- **Kalba:** programos kodas (Prisma modeliai, kintamieji, funkcijos) – anglų kalba. **DB lentelių, stulpelių ir enum reikšmių pavadinimai – lietuvių kalba, tiksliai kaip D3 ER modelyje** (žr. 3 skyrių). Vartotojo sąsaja, pranešimai, el. laiškai ir dokumentacija – lietuvių kalba (D2 KR1, KR4).
- **Tekstai:** visi sąsajos tekstai laikomi viename kalbos faile `src/messages/lt.json` (biblioteka `next-intl`), kad vėliau būtų galima pridėti kitą kalbą (KR2).
- **Formatai:** datos `2026-11-08`, laikas `18:30`, kaina `3,50 €`. Laiko juosta `Europe/Vilnius`, DB saugoma UTC (KR3). Šalis, valiuta, laiko juosta ir kalba nustatomos konfigūracijoje (TR2).
- **Moduliai:** kodas skirstomas pagal esybes: `users`, `restaurants`, `offers`, `reservations`, `payments`, `notifications`, `admin` (PP2). Verslo logika yra `src/server/<modulis>/service.ts`, ne komponentuose.
- **Tikrinimas:** kiekvienas serverio veiksmas tikrina rolę ir ar duomenys priklauso vartotojui (SR3). Įvestis tikrinama Zod schemomis ir naršyklėje, ir serveryje (PR6).
- **Transakcijos:** veiksmai, keičiantys kelias lenteles (rezervavimas, atšaukimas, grąžinimas, išmoka), vykdomi vienoje transakcijoje (DB5).
- **Trynimas:** pasiūlymai, rezervacijos ir mokėjimai niekada fiziškai netrinami – keičiama jų būsena (DB4).
- **Išorinės paslaugos:** Stripe, el. paštas, geokodavimas ir nuotraukų saugykla pasiekiamos per sąsajas (interfaces). Testams kiekviena turi netikrą (`fake`) realizaciją, kuri pasirenkama aplinkos kintamuoju.
- **Paslaptys:** jokių raktų kode. Visi nustatymai – per aplinkos kintamuosius, o jų sąrašas su pavyzdžiais – `.env.example` (DG7, SR8).
- **Etapo pabaiga:** kiekvieno etapo pabaigoje paleidžiami `npm run lint`, `npm run typecheck` ir `npm test`, kurie turi praeiti.
- **Nauji dalykai:** jokių funkcijų, kurių nėra šiame plane. Jei kas neaišku, rinktis paprasčiausią sprendimą, atitinkantį D3, ir parašyti jį į `docs/sprendimai.md`.

---

## 2. Technologijos (D2 PR1–PR9)

| Sritis | Pasirinkimas |
|---|---|
| Kalba, vykdymas | TypeScript, Node.js 22 LTS |
| Karkasas | Next.js (App Router), React, serverio veiksmai ir API maršrutai |
| Sąsaja | Tailwind CSS, shadcn/ui, `lucide-react` piktogramos |
| DB | PostgreSQL 16, Prisma ORM ir migracijos |
| Autentifikacija | Auth.js (v5), Credentials teikėjas, JWT sesijos, `bcryptjs` |
| Validacija | Zod, `react-hook-form` |
| Mokėjimai | Stripe: Payment Element mokėjimui, refunds grąžinimams, Connect (Express) išmokoms restoranams |
| Žemėlapis | Leaflet, `react-leaflet`, OpenStreetMap plytelės |
| Geokodavimas | Nominatim (su savo `User-Agent`, ne dažniau nei 1 užklausa per sekundę) |
| El. paštas | Resend ir `react-email` šablonai |
| Nuotraukos | S3 suderinama saugykla (Supabase Storage), sumažinimas `sharp` iki ≤ 1 MB (VR7, DB7) |
| PWA | `@serwist/next` (service worker), `app/manifest.ts` |
| Testai | Vitest (vienetų ir integraciniai), Playwright (E2E) |
| Kokybė | ESLint, Prettier |
| Vietinė aplinka | Docker Compose (programa ir PostgreSQL viena komanda, PR9) |
| CI | GitHub Actions |

---

## 3. Duomenų modelis (pagal D3 ER, 1 pav.)

**DB pavadinimai lietuviški** (D2 KR4). Prisma modeliai ir laukai kode – angliški, o tikri DB pavadinimai nurodomi per `@@map` ir `@map`:
- Lentelė – D3 esybės pavadinimas mažosiomis raidėmis, pvz. `@@map("vartotojas")`, `@@map("pasiūlymas")`, `@@map("pranešimų_nustatymai")`, `@@map("veiksmų_žurnalas")`.
- Stulpelis – D3 atributas, pvz. `email String @unique @map("el_paštas")`. Visų stulpelių pavadinimai pateikti 3.2 lentelėse.
- Enum reikšmės – lietuviškos per `@map`, pvz. `UNVERIFIED @map("nepatvirtinta")`. Enum tipų pavadinimai DB – per `@@map`, pvz. `@@map("vartotojo_būsena")`.
- PostgreSQL lietuviškas raides pavadinimuose palaiko, o Prisma jas pati kabutėmis apgaubia. Jei kur nors rašoma gryna SQL (`$queryRaw`), pavadinimus su lietuviškomis raidėmis rašyti kabutėse, pvz. `"pasiūlymas"."likęs_kiekis"`.
- Patikra 1 etape: `npx prisma migrate dev` sukuria lenteles lietuviškais pavadinimais (pasitikrinti `\dt` per `psql`).

### 3.1. Enum reikšmės

Kode – kairėje, DB reikšmė (`@map`) – skliaustuose.

```
UserRole (rolė):              CLIENT (klientas) | RESTAURANT (restoranas) | ADMIN (administratorius)
UserStatus (vartotojo_būsena): UNVERIFIED (nepatvirtinta) | ACTIVE (aktyvi) | BLOCKED (užblokuota)
RestaurantType (įstaigos_tipas): RESTAURANT (restoranas) | CAFE (kavinė) | BAKERY (kepykla) | SHOP (parduotuvė)   (TR3)
RestaurantStatus (reg_būsena): PENDING (laukia_patvirtinimo) | APPROVED (patvirtintas) | REJECTED (atmestas) | INACTIVE (neaktyvus)
OfferStatus (pasiūlymo_būsena): ACTIVE (aktyvus) | SOLD_OUT (išparduotas) | CLOSED (uždarytas) | CANCELLED (atšauktas) | REMOVED (pašalintas)
ReservationStatus (rezervacijos_būsena): PENDING_PAYMENT (laukia_apmokėjimo) | PAID (apmokėta) | COMPLETED (įvykdyta) |
                   CANCELLED (atšaukta) | NO_SHOW (neatsiimta) | FAILED (nepavyko)
PaymentStatus (mokėjimo_būsena): PENDING (laukiamas) | SUCCEEDED (sėkmingas) | FAILED (nepavykęs) |
                   REFUNDING (grąžinamas) | REFUND_FAILED (grąžinimo_klaida) | REFUNDED (grąžintas)
PayoutStatus (išmokos_būsena): NOT_PAID (neišmokėta) | PAID (išmokėta)
NotificationType (pranešimo_tipas):
                   NEW_OFFER (naujas_pasiūlymas) | RESERVATION_CONFIRMED (rezervacija_patvirtinta) |
                   PICKUP_REMINDER (priminimas_atsiimti) | POST_REMINDER (priminimas_paskelbti) |
                   RESERVATION_CANCELLED (rezervacija_atšaukta) | OFFER_CANCELLED (pasiūlymas_atšauktas) |
                   OFFER_REMOVED (pasiūlymas_pašalintas) | REFUND_DONE (pinigai_grąžinti) |
                   REFUND_FAILED (grąžinimas_nepavyko) | RESERVATION_BAN (rezervavimo_draudimas) |
                   ACCOUNT_BLOCKED (paskyra_užblokuota) | ACCOUNT_UNBLOCKED (paskyra_atblokuota) |
                   NEW_RESTAURANT_REGISTRATION (nauja_restorano_registracija) |
                   REGISTRATION_APPROVED (registracija_patvirtinta) | REGISTRATION_REJECTED (registracija_atmesta) |
                   RESTAURANT_DEACTIVATED (restoranas_deaktyvuotas)
TokenPurpose (žetono_paskirtis): VERIFY_EMAIL (el_pašto_patvirtinimas) | RESET_PASSWORD (slaptažodžio_atkūrimas)
```

### 3.2. Lentelės

Kiekvienoje lentelėje: pirmas stulpelis – **tikras DB pavadinimas** (lietuviškas, iš D3 ER), antras – lauko pavadinimas Prisma kode. Visiems laukams su skirtingu pavadinimu rašomas `@map("<DB pavadinimas>")`, lentelėms – `@@map`.

**Lentelė `vartotojas`** (modelis `User`)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `id` | `id` | INT, PK, autoincrement |
| `vardas` | `name` | |
| `el_paštas` | `email` | unique |
| `telefonas` | `phone` | nullable |
| `slaptažodžio_maiša` | `passwordHash` | bcrypt |
| `rolė` | `role` | enum `rolė` |
| `būsena` | `status` | enum `vartotojo_būsena` |
| `restorano_id` | `restaurantId` | FK, unique, nullable. Restoranas turi lygiai vieną paskyrą, kuri jį „valdo“ |
| `rezervuoti_draudžiama_iki` | `reservationBannedUntil` | nullable |
| `nesėkmingi_prisijungimai` | `failedLogins` | default 0 |
| `užrakinta_iki` | `lockedUntil` | nullable |
| `žetonas` | `token` | nullable; vienas laukas el. pašto patvirtinimui ir slaptažodžio atkūrimui |
| `žetono_galiojimas` | `tokenExpiresAt` | nullable |
| `žetono_paskirtis` | `tokenPurpose` | enum `žetono_paskirtis`, nullable (techninis papildymas, D3 ER jo nėra) |
| `paskutinis_prisijungimas` | `lastLoginAt` | nullable |
| `sutikimo_data` | `consentAt` | |
| `sukurta` | `createdAt` | default now |
| `atnaujinta` | `updatedAt` | @updatedAt |

**Lentelė `restoranas`** (modelis `Restaurant`)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `id` | `id` | INT, PK |
| `pavadinimas` | `name` | |
| `įmonės_kodas` | `companyCode` | |
| `tipas` | `type` | enum `įstaigos_tipas` |
| `adresas` | `address` | |
| `platuma` | `lat` | Decimal(9,6) |
| `ilguma` | `lng` | Decimal(9,6) |
| `telefonas` | `phone` | |
| `vmvt_numeris` | `vmvtNumber` | |
| `aprašymas` | `description` | nullable |
| `darbo_laikas` | `openingHours` | nullable |
| `priminimo_laikas` | `reminderTime` | „HH:mm“, nullable |
| `išmokų_sąskaita` | `payoutAccountId` | nullable; Stripe Connect paskyros ID `acct_...` |
| `reg_būsena` | `status` | enum `reg_būsena` |
| `atmetimo_priežastis` | `rejectionReason` | nullable |
| `sukurta` | `createdAt` | |
| `atnaujinta` | `updatedAt` | |

**Lentelė `pasiūlymas`** (modelis `Offer`)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `id` | `id` | INT, PK |
| `restorano_id` | `restaurantId` | FK |
| `pavadinimas` | `title` | |
| `aprašymas` | `description` | |
| `nuotraukos_url` | `photoUrl` | nullable |
| `alergenai` | `allergens` | |
| `kiekis` | `quantity` | |
| `likęs_kiekis` | `remainingQuantity` | |
| `pradinė_kaina` | `originalPrice` | Decimal(8,2) |
| `nuolaidos_kaina` | `discountPrice` | Decimal(8,2) |
| `atsiėmimo_pradžia` | `pickupStart` | |
| `atsiėmimo_pabaiga` | `pickupEnd` | |
| `būsena` | `status` | enum `pasiūlymo_būsena` |
| `būsenos_laikas` | `statusChangedAt` | nullable |
| `priežastis` | `reason` | atšaukimo arba pašalinimo priežastis, nullable |
| `sukurta` | `createdAt` | |
| `atnaujinta` | `updatedAt` | |

Indeksai: (`būsena`, `atsiėmimo_pabaiga`), `restorano_id`, (`platuma`, `ilguma`) per restoraną (DB6).

**Lentelė `rezervacija`** (modelis `Reservation`)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `id` | `id` | INT, PK |
| `kliento_id` | `clientId` | FK į `vartotojas` |
| `pasiūlymo_id` | `offerId` | FK |
| `kiekis` | `quantity` | |
| `suma` | `amount` | Decimal(8,2) |
| `būsena` | `status` | enum `rezervacijos_būsena` |
| `atsiėmimo_kodas` | `pickupCode` | 6 simboliai, nullable |
| `galioja_iki` | `expiresAt` | laikinos rezervacijos pabaiga |
| `apmokėjimo_laikas` | `paidAt` | nullable |
| `atsiėmimo_laikas` | `pickedUpAt` | nullable |
| `atšaukimo_laikas` | `cancelledAt` | nullable |
| `sukurta` | `createdAt` | |

**Lentelė `mokėjimas`** (modelis `Payment`)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `id` | `id` | INT, PK |
| `rezervacijos_id` | `reservationId` | FK, unique. Rezervacija turi 0 arba 1 mokėjimą; grąžinimas yra to paties įrašo būsena |
| `suma` | `amount` | Decimal(8,2) |
| `valiuta` | `currency` | default `EUR` |
| `teikėjo_operacijos_id` | `providerOperationId` | unique; Stripe PaymentIntent ID |
| `būsena` | `status` | enum `mokėjimo_būsena` |
| `priežastis` | `reason` | nesėkmės arba grąžinimo priežastis, nullable |
| `komisinis` | `commission` | Decimal(8,2) |
| `restorano_suma` | `restaurantAmount` | Decimal(8,2) |
| `išmokos_būsena` | `payoutStatus` | enum `išmokos_būsena`, default `neišmokėta` |
| `išmokėjimo_laikas` | `paidOutAt` | nullable |
| `grąžinimo_id` | `refundId` | unique, nullable |
| `grąžinimo_laikas` | `refundedAt` | nullable |
| `grąžinimo_bandymai` | `refundAttempts` | default 0 |
| `sukurta` | `createdAt` | |

**Lentelė `pranešimas`** (modelis `Notification`)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `id` | `id` | INT, PK |
| `gavėjo_id` | `recipientId` | FK į `vartotojas` |
| `tipas` | `type` | enum `pranešimo_tipas` |
| `tekstas` | `text` | |
| `išsiųstas_el_paštu` | `emailSent` | default false |
| `perskaitytas` | `read` | default false |
| `el_laiškas_privalomas` | `emailRequired` | default false; techninis papildymas el. laiškų eilei |
| `nuoroda` | `link` | nullable; techninis papildymas |
| `sukurta` | `createdAt` | |

**Lentelė `pranešimų_nustatymai`** (modelis `NotificationSettings`, tik klientams)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `vartotojo_id` | `userId` | PK, FK |
| `platuma` | `lat` | Decimal(9,6), nullable |
| `ilguma` | `lng` | Decimal(9,6), nullable |
| `spindulys_km` | `radiusKm` | 1–20, default 3 |
| `el_pašto_sutikimas` | `emailConsent` | sutikimas gauti laiškus apie naujus pasiūlymus |
| `atnaujinta` | `updatedAt` | |

**Lentelė `veiksmų_žurnalas`** (modelis `AuditLog`)

| DB stulpelis | Kode | Tipas, pastabos |
|---|---|---|
| `id` | `id` | INT, PK |
| `vartotojo_id` | `userId` | FK, nullable |
| `veiksmas` | `action` | |
| `objekto_tipas` | `entityType` | |
| `objekto_id` | `entityId` | |
| `duomenys` | `data` | JSON |
| `laikas` | `createdAt` | |

Pagalbinės techninės lentelės (D3 ER jų nėra, nes jos nėra dalykinės srities duomenys): `užklausų_ribojimas` (R36) ir, tik kūrimo aplinkoje, `bandomieji_laiškai` (2 etapas). Jų stulpeliai taip pat lietuviški.

---

## 4. Verslo taisyklės (privalomos, pagal D2 ir D3)

### 4.1. Paskyros
- **R1. Kliento registracija:** vardas, el. paštas, telefonas, slaptažodis ir sutikimas su taisyklėmis bei privatumo politika.
  - El. paštas unikalus, slaptažodis ≥ 8 simboliai, saugoma tik bcrypt maiša.
  - Paskyra sukuriama `UNVERIFIED`, išsiunčiama patvirtinimo nuoroda (galioja 24 val.).
  - Paspaudus nuorodą paskyra tampa `ACTIVE`.
- **R2. Prisijungimas:** galimas tik su `ACTIVE` paskyra.
  - Po 5 nesėkmingų bandymų iš eilės `lockedUntil = now + 15 min`; sėkmingai prisijungus skaitiklis nunulinamas.
  - Užblokuota paskyra prisijungti negali.
  - Restorano paskyrai prisijungus, jei restoranas `INACTIVE`, jis vėl tampa `APPROVED`.
- **R3. Sesija:** administratoriaus sesija baigiasi po 8 val., kitų vartotojų – po 30 dienų neaktyvumo (SR9).
- **R4. Slaptažodžio atkūrimas:** vienkartinė nuoroda, galioja 1 val.
- **R5. Paskyros duomenų keitimas:** vardas, el. paštas, telefonas, slaptažodis (keičiant būtinas ir dabartinis). Naujas el. paštas turi būti unikalus.
- **R6. Kliento paskyros ištrynimas:**
  - Reikia įvesti slaptažodį.
  - Draudžiama, kol yra `PAID` rezervacijų.
  - Ištrinant asmens duomenys nuasmeninami: vardas „Ištrintas vartotojas“, el. paštas `deleted-<id>@invalid`, telefonas null, slaptažodžio maiša atsitiktinė. Rezervacijos ir mokėjimai lieka.
- **R7. Administratorius** per sistemą neregistruojamas. Jį sukuria kūrėjas komanda `npm run create-admin -- --email ... --password ...`.
- **R8. Blokavimas:** administratorius blokuoja arba atblokuoja tik aktyvią arba užblokuotą paskyrą, su privaloma priežastimi.
  - Vartotojui siunčiamas el. laiškas.
  - Užblokuoto kliento `PAID` rezervacijos lieka galioti.
  - Atblokavus galiojantis rezervavimo draudimas lieka.

### 4.2. Restoranai
- **R9. Registracija:**
  - Restorano duomenys: pavadinimas, įmonės kodas, tipas, telefonas, adresas, VMVT numeris. Paskyros duomenys: profilio pavadinimas (`User.name`), el. paštas, slaptažodis. Taip pat sutikimas.
  - Adresas geokoduojamas.
  - Sukuriamas restoranas `PENDING` ir paskyra `UNVERIFIED` su patvirtinimo laišku.
  - **Administratorius registraciją mato ir gauna pranešimą tik tada, kai el. paštas patvirtintas.**
- **R10. Pakartotinė registracija po atmetimo:** jei tuo pačiu el. paštu registruojasi restoranas, kurio būsena `REJECTED`, senas restorano ir paskyros įrašai ištrinami ir sukuriami nauji. Ankstesnis sprendimas lieka `AuditLog`. Kitais atvejais užimtas el. paštas – klaida.
- **R11. Sprendimas:** administratorius tvirtina tik restoranų registracijas: `APPROVED` arba `REJECTED` su privaloma priežastimi. Abiem atvejais siunčiamas laiškas.
- **R12. Restorano duomenų langas:**
  - Keičiama: adresas, telefonas, aprašymas, darbo laikas, priminimo laikas, išmokų sąskaita.
  - Nekeičiama: pavadinimas, įmonės kodas, VMVT numeris.
  - Pakeitus adresą koordinatės perskaičiuojamos.
  - Keisti gali tik `APPROVED` restorano paskyra.
- **R13. Išmokų sąskaita:** mygtukas „Susieti Stripe paskyrą“ sukuria Stripe Connect Express paskyrą ir nukreipia į Stripe onboarding. Grįžus įrašomas `payoutAccountId`. Lange rodomas priminimas, kad be sąskaitos skelbti negalima.
- **R14. Neaktyvumas:**
  - `APPROVED` restoranas, kuris 12 mėn. neskelbė pasiūlymų ir neturėjo rezervacijų, tampa `INACTIVE` ir gauna laišką.
  - Neaktyvus nerodomas paieškoje ir negali skelbti.
  - Restoranas pats veiklos nutraukti negali.

### 4.3. Pasiūlymai
- **R15. Skelbimas:**
  - Gali tik `APPROVED` restoranas su `payoutAccountId`.
  - Laukai: pavadinimas, aprašymas, nuotrauka (neprivaloma), alergenai, kiekis, pradinė ir nuolaidos kaina, atsiėmimo pradžia ir pabaiga.
  - Ribos: kiekis 1–999; nuolaidos kaina < pradinė; pabaiga > pradžia ir > dabar.
  - `remainingQuantity = quantity`, būsena `ACTIVE`.
  - Nuolaida % = (pradinė − nuolaidos) / pradinė × 100.
- **R16. Redagavimas:** galimas, kol `ACTIVE` arba `SOLD_OUT`. Jei yra rezervacijų (`PENDING_PAYMENT` arba `PAID`):
  - kainų ir atsiėmimo laiko keisti negalima;
  - kiekis negali būti mažesnis už rezervuotą;
  - `remaining = quantity − rezervuota`.
  - Padidinus kiekį `SOLD_OUT` tampa `ACTIVE`.
- **R17. Atšaukimas (darbuotojas) ir pašalinimas (administratorius):** su priežastimi ir patvirtinimo langu, kuriame parodomos pasekmės, pvz. „Bus atšauktos 3 rezervacijos ir grąžinti pinigai“ (PN5). Būsena atitinkamai `CANCELLED` arba `REMOVED`.
  - `PAID` rezervacijos → `CANCELLED`, inicijuojamas grąžinimas.
  - `PENDING_PAYMENT` → `FAILED`, Stripe PaymentIntent atšaukiamas.
  - Informuojami klientai, o pašalinus pasiūlymą – ir restoranas.
- **R18. Būsenos:**
  - Kai `remaining = 0`, pasiūlymas tampa `SOLD_OUT`; kiekiui grįžus – vėl `ACTIVE`.
  - Pasibaigus `pickupEnd`, tampa `CLOSED`.
  - `CLOSED`, `CANCELLED`, `REMOVED` yra galutinės.
- **R19. Paieška:**
  - Rodomi `ACTIVE` pasiūlymai su `remaining > 0`, kurių restoranas `APPROVED`.
  - Filtrai: vieta (naršyklės arba įvestas adresas), spindulys, kaina, atsiėmimo laikas.
  - Rikiuojama pagal atstumą (Haversino formulė SQL užklausoje su ribojančiu stačiakampiu pagal `lat/lng`).
  - Sąrašo ir žemėlapio perjungimas (IR6). Svečias paiešką mato be prisijungimo.

### 4.4. Rezervacijos ir mokėjimai
- **R20. Rezervavimas (sprendimų medis, D3 10 pav.):** tikrinama, ar:
  - klientas prisijungęs;
  - neturi galiojančio draudimo;
  - pasiūlymas `ACTIVE`;
  - užtenka kiekio.
  - Kiekis mažinamas atomiškai: `UPDATE "pasiūlymas" SET "likęs_kiekis" = "likęs_kiekis" - q WHERE id = ? AND "būsena" = 'aktyvus' AND "likęs_kiekis" >= q` (arba Prisma `updateMany` su tomis pačiomis sąlygomis). Jei pakeista 0 eilučių – klaida „Likusio kiekio nepakanka. Pasirinkite mažesnį kiekį.“ (VR5, PN2).
  - Sukuriama `PENDING_PAYMENT` rezervacija, `expiresAt = now + 10 min`, `amount = q × discountPrice`.
  - Sukuriamas `Payment` (`PENDING`) su Stripe PaymentIntent.
- **R21. Apmokėjimo langas:**
  - Rodomas laikmatis, santrauka ir Stripe Payment Element.
  - Mygtukas „Atšaukti“: rezervacija `FAILED`, kiekis grąžinamas, PaymentIntent atšaukiamas.
  - Stripe Checkout nenaudoti: jo minimalus galiojimas 30 min, o mums reikia 10 min.
- **R22. Mokėjimo rezultatas** priimamas tik iš Stripe webhook su patikrintu parašu (SR7). Tas pats įvykis apdorojamas tik kartą (PT4).
  - `payment_intent.succeeded`: mokėjimas `SUCCEEDED`, rezervacija `PAID`, `paidAt`, sugeneruojamas atsiėmimo kodas, pranešimas ir laiškas klientui.
  - `payment_intent.payment_failed` arba praėjo 10 min.: mokėjimas `FAILED`, rezervacija `FAILED`, kiekis grąžinamas.
  - Jei sėkmės pranešimas atėjo, kai rezervacija jau `FAILED`, pinigai automatiškai grąžinami.
- **R23. Atsiėmimo kodas:** 6 simboliai `A–Z0–9` be panašių (`0/O`, `1/I`), unikalus tarp to restorano `PAID` rezervacijų. Tikrinama transakcijoje, kartojama, jei kodas užimtas.
- **R24. Kliento atšaukimas:**
  - Tik `PAID` ir tik iki `pickupStart`.
  - Rezervacija `CANCELLED`, grąžinama visa suma.
  - Kiekis grąžinamas, jei pasiūlymas `ACTIVE` arba `SOLD_OUT` (`SOLD_OUT` → `ACTIVE`).
- **R25. Kodo patikrinimas (darbuotojas):** rezervacija turi priklausyti jo restoranui, būti `PAID`, o `pickupEnd` dar nepasibaigęs.
  - Sėkmės atveju `COMPLETED`, `pickedUpAt`, inicijuojama išmoka.
  - Rodomas patiekalas, kiekis, kliento vardas ir telefonas.
  - Lange šalia – šios dienos rezervacijų sąrašas.
- **R26. Neatsiėmimas:**
  - Pasibaigus `pickupEnd`, `PAID` → `NO_SHOW`; pinigai negrąžinami, inicijuojama išmoka restoranui.
  - Jei klientas per 30 dienų turi 3 `NO_SHOW`: `reservationBannedUntil = now + 7 d`, pranešimas. Kitos funkcijos lieka prieinamos.
- **R27. Grąžinimas:**
  - Mokėjimas → `REFUNDING`, `refundAttempts = 0`, Stripe refund.
  - Patvirtinus: `REFUNDED`, `refundId`, `refundedAt`, pranešimas klientui.
  - Nepavykus: kartojama kas 15 min., `refundAttempts + 1`.
  - Po 3 nepavykusių pakartojimų `REFUND_FAILED`, pranešimas administratoriui.
- **R28. Komisinis ir išmoka:**
  - Išmoka vykdoma, kai rezervacija `COMPLETED` arba `NO_SHOW`.
  - `commission = round(amount × COMMISSION_PERCENT / 100, 2)`, `restaurantAmount = amount − commission`.
  - Stripe Transfer į `payoutAccountId`, `payoutStatus = PAID`, `paidOutAt`.
  - Mokėjimas vyksta platformos paskyroje („separate charges and transfers“), todėl grąžinimai daromi prieš išmoką ir pinigų iš restorano grąžinti nereikia.
  - `COMMISSION_PERCENT` – aplinkos kintamasis, default `10` (D2 5.4: komisinis 10 %).

### 4.5. Pranešimai
- **R29.** Kiekvienas įvykis sukuria `Notification` įrašą (pranešimų skydelis). El. laiškai siunčiami per eilę (žr. R34):
  - **naujus pasiūlymus** – tik klientams su `emailConsent`;
  - **paskyros, rezervacijų, mokėjimų ir registracijos įvykius** – visada.
- **R30.** Naujas pasiūlymas: pranešimas klientams, kurių `NotificationSettings` spindulyje yra restoranas.
- **R31.** Priminimai:
  - klientui – likus 30 min. iki `pickupStart`, su adresu ir kodu;
  - restoranui – kasdien `reminderTime` (Europe/Vilnius) priminimas paskelbti likusį maistą.
- **R32.** Pranešimų sąsaja:
  - viršuje neperskaitytų pranešimų ženklelis;
  - atidarius pranešimas pažymimas perskaitytu;
  - mygtukas „Pažymėti visus kaip perskaitytus“.
- **R33.** Pranešimų nustatymus (vieta, spindulys 1–20 km, el. pašto sutikimas) keičia **tik klientas**. Vieta saugoma tik jam sutikus.

### 4.6. Laiko užduotys (paleidžiamos kas minutę, VR6)
- **R34.** Endpoint `POST /api/cron/tick` saugomas antrašte `Authorization: Bearer $CRON_SECRET`. Kiekvienas žingsnis idempotentiškas. Žingsniai:
  1. Pasibaigę `PENDING_PAYMENT` → `FAILED`, kiekis grąžinamas, PaymentIntent atšaukiamas.
  2. Pasiūlymai su `pickupEnd < now` → `CLOSED`.
  3. `PAID` su `pickupEnd < now` → `NO_SHOW`, draudimų tikrinimas (R26).
  4. Išmokos `COMPLETED` ir `NO_SHOW` rezervacijoms, kurių `payoutStatus = NOT_PAID`.
  5. Grąžinimų pakartojimai (R27).
  6. Priminimai klientams ir restoranams (R31). Kad nebūtų siunčiama du kartus, žiūrėti į `Notification` įrašus.
  7. El. laiškų eilė: neišsiųsti, bet privalomi laiškai siunčiami, `emailSent = true`. Jei el. pašto paslauga neveikia, bandoma kitą kartą (PT5).
  8. Kartą per parą (pvz. 03:00): neaktyvių restoranų žymėjimas (R14).
- Tos pačios patikros (1–3) atliekamos ir „tingiai“: kai rodomas pasiūlymas ar rezervacija, kad būsena būtų teisinga net jei cron vėluoja.

### 4.7. Saugumas ir žurnalas
- **R35.** `AuditLog` įrašomi:
  - prisijungimai;
  - visi administratoriaus veiksmai (SR10);
  - mokėjimų ir grąžinimų įvykiai;
  - restorano sprendimai;
  - sistemos klaidos.
- **R36.** Užklausų dažnio ribojimas prisijungimui, registracijai ir slaptažodžio atkūrimui (SR5). Užtenka paprasto ribotuvo DB lentelėje `užklausų_ribojimas`, nes programa neturi saugoti būsenos atmintyje (TR4).
- **R37.** CSRF apsaugą suteikia Next.js serverio veiksmai ir Auth.js. Jokio `dangerouslySetInnerHTML` su vartotojo tekstu. Visos DB užklausos per Prisma (SR4).

---

## 5. Langai (pagal D3 maketus `docs/maketai/`)

Bendra struktūra (IR1):
- **Klientas:** viršuje meniu: Pasiūlymai, Mano rezervacijos, Pranešimai, Paskyra.
- **Restorano darbuotojas ir administratorius:** meniu kairėje.
- **Sąsaja** prisitaiko nuo 360 px pločio (IR3).
- **Mygtukai:** pagrindinis veiksmas – pagrindine spalva, negrįžtami veiksmai – raudona (IR4).
- **Pranešimai:** sėkmės – trumpam (toast), klaidos – kol uždaroma (PN4). Formos klaidos rodomos prie lauko (PN3).

| Langas | Maketas | Maršrutas |
|---|---|---|
| Prisijungimas, kliento registracija | `wfk1.png` | `/prisijungti`, `/registracija` |
| Pasiūlymų paieška (sąrašas ir žemėlapis) | `wfk2.png` | `/` |
| Pasiūlymo informacija | `wfk3.png` | `/pasiulymai/[id]` |
| Apmokėjimas ir patvirtinimas | `wfk4.png` | `/rezervacijos/[id]/apmoketi` |
| Mano rezervacijos | `wfk5.png` | `/rezervacijos` |
| Pranešimai, paskyra ir nustatymai | `wfk6.png` | `/pranesimai`, `/paskyra` |
| Restorano registracija | `wfr.png` | `/registracija/restoranas` |
| Restorano duomenys | `wf11.png` | `/restoranas/duomenys` |
| Restorano pasiūlymai | `wf5.png` | `/restoranas/pasiulymai` |
| Pasiūlymo paskelbimas ir redagavimas | `wf6.png` | `/restoranas/pasiulymai/naujas`, `/[id]` |
| Atsiėmimo kodo patikrinimas | `wf7.png` | `/restoranas/atsiemimas` |
| Dienos suvestinė | `wf8.png` | `/restoranas/suvestine` |
| Restoranų registracijos | `wf9.png` | `/admin/restoranai` |
| Pasiūlymų valdymas | `wf10.png` | `/admin/pasiulymai` |
| Vartotojai | `wf12.png` | `/admin/vartotojai` |

Papildomi puslapiai:
- el. pašto patvirtinimas `/patvirtinti?token=`;
- slaptažodžio atkūrimas `/atkurti`;
- naudojimosi taisyklės `/taisykles`;
- privatumo politika `/privatumas`;
- neprisijungus offline puslapis `/offline`.

**Dienos suvestinė (R38):** pasirinktai dienai rodoma:
- parduotų, atsiimtų, neatsiimtų ir atšauktų porcijų skaičius;
- pajamos = `COMPLETED` + `NO_SHOW` rezervacijų sumų suma;
- pasiūlymų ir rezervacijų lentelės.

Darbuotojas mato tik savo restorano duomenis.

---

## 6. Realizavimo etapai

Kiekvieno etapo pabaigoje: lint, typecheck ir testai praeina; atnaujinamas `README.md`; commit.

### 1 etapas. Projekto pagrindas
- `create-next-app` (TypeScript, App Router, Tailwind, ESLint), Prettier, shadcn/ui, next-intl su `lt.json`.
- `docker-compose.yml`: `db` (postgres:16) ir `app`. `npm run dev` veikia ir be Docker, jei DB jau paleista.
- `Dockerfile` (multi-stage, Next.js `output: "standalone"`). Starto komanda: `prisma migrate deploy && node server.js` (DG5).
- Prisma schema pagal 3 skyrių ir pirmoji migracija. `prisma/seed.ts` su demonstraciniais duomenimis:
  - 1 administratorius;
  - 3 patvirtinti restoranai Vilniuje su koordinatėmis;
  - 2 klientai;
  - keli pasiūlymai.
- `src/lib/config.ts` – visų aplinkos kintamųjų Zod validacija; `.env.example`.
- Vitest ir Playwright konfigūracija, vienas pavyzdinis testas.
- GitHub Actions `ci.yml`: install → lint → typecheck → Vitest (su Postgres service) → Playwright.
- Bendras išdėstymas (layout) su kliento viršutiniu meniu ir darbuotojo bei administratoriaus šoniniu meniu.

### 2 etapas. Paskyros ir autentifikacija
- Auth.js Credentials, rolės sesijoje, `middleware.ts` maršrutų apsaugai pagal rolę.
- R1–R8:
  - registracija;
  - el. pašto patvirtinimas;
  - prisijungimas su užrakinimu;
  - slaptažodžio atkūrimas;
  - paskyros keitimas ir ištrynimas;
  - `create-admin` skriptas.
- Sąsaja `EmailSender` su realizacijomis `ResendEmailSender` ir `FakeEmailSender` (laiškai rašomi į DB lentelę `bandomieji_laiškai` arba į konsolę), pasirenkamomis per `EMAIL_PROVIDER`.
- Vienetų ir integraciniai testai šioms taisyklėms.

### 3 etapas. Restoranai ir administratoriaus patvirtinimas
- R9–R13:
  - restorano registracija;
  - pakartotinė registracija po atmetimo;
  - registracijų sąrašas administratoriui (filtrai pagal būseną, matomi tik patvirtinto el. pašto);
  - patvirtinimas ir atmetimas;
  - restorano duomenų langas.
- `Geocoder` sąsaja: `NominatimGeocoder` ir `FakeGeocoder`.
- Stripe Connect onboarding: `StripePayoutAccounts` ir fake realizacija.

### 4 etapas. Pasiūlymai ir paieška
- R15–R19:
  - paskelbimas su peržiūra;
  - nuotraukos įkėlimas (`ImageStorage` sąsaja: `SupabaseStorage` ir `LocalStorage`; `sharp` sumažinimas);
  - redagavimas;
  - atšaukimas (kol kas be grąžinimų – juos prijungti 5 etape);
  - darbuotojo pasiūlymų sąrašas.
- Paieška su Leaflet žemėlapiu ir sąrašu. Žemėlapis kraunamas tik naršyklėje (`dynamic(..., { ssr: false })`). Jei žemėlapio paslauga neveikia, rodomas tik sąrašas (PT5).

### 5 etapas. Rezervavimas ir mokėjimai
- `PaymentProvider` sąsaja:
  - `createPaymentIntent`, `cancelPaymentIntent`, `refund`, `transfer`;
  - realizacijos `StripePaymentProvider` ir `FakePaymentProvider`.
  - Fake: testams ir demonstracijai be Stripe; turi testinį maršrutą, kuris imituoja webhook sėkmę ar nesėkmę ir veikia tik kai `PAYMENT_PROVIDER=fake`.
- R20–R24, R27: rezervavimas, apmokėjimo langas su laikmačiu, webhook `/api/webhooks/stripe`, atsiėmimo kodas, „Mano rezervacijos“, kliento atšaukimas, grąžinimai.
- Pasiūlymo atšaukimas ir pašalinimas dabar atšaukia rezervacijas ir grąžina pinigus (R17).
- Konkurencingumo testas: 20 lygiagrečių rezervacijų tam pačiam pasiūlymui su likučiu 5 – parduota lygiai 5 (VR5).

### 6 etapas. Atsiėmimas, suvestinė, išmokos
- R25, R26, R28, R38:
  - kodo patikrinimo langas su dienos rezervacijomis;
  - neatsiėmimas ir draudimas;
  - išmokos su komisiniu;
  - dienos suvestinė.

### 7 etapas. Pranešimai ir laiko užduotys
- R29–R34:
  - pranešimų kūrimas viename servise `notifications/service.ts`;
  - pranešimų langas, ženklelis, „Pažymėti visus“;
  - kliento nustatymai;
  - el. laiškų šablonai su `react-email` (PN6: tema, restoranas, adresas, laikas, kodas, nuoroda);
  - `/api/cron/tick`.
- Neaktyvių restoranų žymėjimas (R14) ir grąžinimas į `APPROVED` prisijungus.

### 8 etapas. Administratorius
- Pasiūlymų paieška ir pašalinimas su patvirtinimo langu (R17).
- Vartotojų sąrašas su paieška ir filtrais pagal rolę ir būseną; blokavimas ir atblokavimas su priežastimi (R8).
- Nepavykusių grąžinimų sąrašas.
- Visi administratoriaus veiksmai įrašomi į `AuditLog`.

### 9 etapas. PWA (progresyvioji žiniatinklio programa)
- `app/manifest.ts`:
  - `name`: „Likusio maisto platforma“;
  - `short_name`;
  - `start_url: "/"`, `display: "standalone"`, `lang: "lt"`;
  - spalvos;
  - ikonos 192, 512 ir maskable 512 (sugeneruoti paprastą logotipą SVG → PNG).
- Service worker su `@serwist/next`:
  - statiniai failai ir šriftai – cache-first;
  - puslapiai – network-first su atsarginiu `/offline` puslapiu;
  - API, autentifikacija, Stripe ir `/api/webhooks/*` **niekada nekešuojami**.
- „Įdiegti programėlę“ mygtukas (įvykis `beforeinstallprompt`) ir iOS instrukcija („Bendrinti → Į pradžios ekraną“).
- Atsiėmimo kodas lange „Mano rezervacijos“ matomas ir be interneto: paskutinis sąrašas saugomas `localStorage`.
- Patikra: Lighthouse PWA ir Chrome „Install“ veikia; aprašyti `docs/pwa.md`.
- Pastaba: D2 PR1 sako, kad atskiros mobiliosios programėlės nekuriamos. PWA – ta pati interneto sistema, kurią galima įsidiegti į telefoną, todėl reikalavimui neprieštarauja.

### 10 etapas. Testavimo scenarijai ir testai (visai sistemai)
1. Sukurti `docs/testavimas/scenarijai.md` – lentelę su visais scenarijais (žr. 7 skyrių). Kiekvienas scenarijus turi:
   - ID;
   - panaudos atvejį (PA1–PA21) arba taisyklę (R...);
   - pradines sąlygas;
   - žingsnius;
   - laukiamą rezultatą;
   - tipą (unit, integracinis, E2E, rankinis);
   - testo failą.
2. Kiekvienam automatizuojamam scenarijui – testas:
   - **Vitest unit:** grynos funkcijos (kainos, nuolaida, komisinis, atstumas, kodo generavimas, būsenų perėjimai, validacijos).
   - **Vitest integraciniai:** servisai su tikra testine PostgreSQL DB (`DATABASE_URL` į atskirą `test` DB, prieš kiekvieną failą išvaloma) ir fake išorinėmis paslaugomis. Laikas valdomas `vi.setSystemTime` – 10 min. galiojimui, neatsiėmimui, priminimams, 12 mėn. neaktyvumui.
   - **Playwright E2E:** pagrindiniai vartotojų keliai naršyklėje su `PAYMENT_PROVIDER=fake`, `EMAIL_PROVIDER=fake`, `GEOCODER=fake`. Mobilaus ekrano projektas (360 px) ir kompiuterio projektas.
   - **Rankinis Stripe testas:** vienas scenarijus su tikru Stripe testavimo režimu ir `stripe listen` – aprašyti žingsnius, kortelės `4242 4242 4242 4242` ir `4000 0000 0000 0002`.
3. `npm run test:coverage` – tikslas ≥ 80 % `src/server/**`.
4. Sugeneruoti `docs/testavimas/ataskaita.md`: kiek scenarijų, kiek automatizuota, rezultatai, padengimas.

### 11 etapas. Diegimas ir dokumentacija
- `README.md` lietuviškai (PP5):
  - kas tai;
  - kaip paleisti vietoje;
  - aplinkos kintamieji;
  - testai;
  - nuoroda į `docs/diegimas.md`.
- `docs/diegimas.md` pagal 8 skyrių, žingsnis po žingsnio su ekrano nuorodomis, kurie mygtukai spaudžiami.
- GitHub Actions `deploy.yml`: po sėkmingo CI `main` šakoje iškviečia Render deploy hook (DG4).
- Galutinė patikra internete pagal `docs/testavimas/scenarijai.md` „dūmų“ (smoke) scenarijus.

---

## 7. Testavimo scenarijų sąrašas (minimalus)

Claude Code juos išplečia `docs/testavimas/scenarijai.md`. Tipas: U – unit, I – integracinis, E – E2E, R – rankinis.

| ID | Scenarijus | Tipas |
|---|---|---|
| TS01 | Kliento registracija, patvirtinimo laiškas, nuorodos paspaudimas → ACTIVE | I, E |
| TS02 | Registracija su užimtu el. paštu, per trumpu slaptažodžiu, be sutikimo → klaidos prie laukų | U, E |
| TS03 | Prisijungimas nepatvirtinta paskyra draudžiamas | I |
| TS04 | 5 neteisingi slaptažodžiai → užrakinta 15 min., po 15 min. vėl galima | I |
| TS05 | Slaptažodžio atkūrimas, nuoroda veikia vieną kartą ir 1 val. | I |
| TS06 | Paskyros duomenų keitimas, naujas el. paštas užimtas → klaida | I |
| TS07 | Paskyros ištrynimas su slaptažodžiu; su PAID rezervacija – draudžiama; duomenys nuasmeninti | I, E |
| TS08 | Restorano registracija → PENDING; administratorius nemato, kol el. paštas nepatvirtintas | I |
| TS09 | Administratorius patvirtina / atmeta su priežastimi, laiškas restoranui | I, E |
| TS10 | Atmestas restoranas registruojasi tuo pačiu el. paštu → seni įrašai ištrinti, žurnale lieka | I |
| TS11 | Restorano duomenų keitimas, adreso keitimas perskaičiuoja koordinates | I |
| TS12 | Be išmokų sąskaitos skelbti negalima; susiejus – galima | I, E |
| TS13 | Pasiūlymo paskelbimas: validacijos (kiekis 1–999, kainos, laikai), nuotrauka ≤ 1 MB | U, I, E |
| TS14 | Redagavimas, kai yra rezervacijų: kainos ir laiko keisti negalima, kiekis ≥ rezervuotas | I |
| TS15 | Paieška: tik ACTIVE ir patvirtintų restoranų, spindulys, filtrai, rikiavimas pagal atstumą | I, E |
| TS16 | Svečias mato paiešką, bet rezervuojant nukreipiamas prisijungti | E |
| TS17 | Rezervavimas ir sėkmingas apmokėjimas → PAID, kodas, pranešimas, laiškas | I, E |
| TS18 | Kiekio nepakanka → pranešimas, rezervacija nesukurta | I, E |
| TS19 | Lygiagretus rezervavimas – neparduota daugiau nei likutis | I |
| TS20 | Neapmokėta per 10 min. → FAILED, kiekis grąžintas | I |
| TS21 | Klientas apmokėjimo lange spaudžia „Atšaukti“ → FAILED | I, E |
| TS22 | Mokėjimas atmestas → FAILED | I |
| TS23 | Webhook su neteisingu parašu atmetamas; tas pats įvykis du kartus apdorojamas vieną kartą | I |
| TS24 | Sėkmės webhook po galiojimo pabaigos → automatinis grąžinimas | I |
| TS25 | Kliento atšaukimas iki pradžios → grąžinimas, kiekis grįžta, SOLD_OUT → ACTIVE; po pradžios – draudžiama | I, E |
| TS26 | Darbuotojas atšaukia pasiūlymą: PAID → CANCELLED su grąžinimu, PENDING_PAYMENT → FAILED | I, E |
| TS27 | Administratorius pašalina pasiūlymą, restoranas ir klientai informuoti | I, E |
| TS28 | Kodo patikrinimas: teisingas → COMPLETED ir išmoka; svetimo restorano, pasibaigęs arba neteisingas → klaida | I, E |
| TS29 | Neatsiėmimas → NO_SHOW, pinigai negrąžinti, išmoka; 3 per 30 d. → draudimas 7 d. | I |
| TS30 | Grąžinimo klaida → 3 pakartojimai kas 15 min. → REFUND_FAILED, pranešimas administratoriui | I |
| TS31 | Komisinis ir restorano suma apskaičiuojami teisingai (apvalinimas) | U |
| TS32 | Pasiūlymas uždaromas pasibaigus atsiėmimo laikui | I |
| TS33 | Naujo pasiūlymo pranešimas tik klientams spindulyje; el. laiškas tik su sutikimu | I |
| TS34 | Priminimai: klientui 30 min. iki pradžios, restoranui nustatytu laiku; ne dvigubai | I |
| TS35 | Pranešimų ženklelis, atidarius – perskaitytas, „Pažymėti visus“ | E |
| TS36 | Pranešimų nustatymus mato ir keičia tik klientas | I, E |
| TS37 | Restoranas 12 mėn. be veiklos → INACTIVE, nerodomas; prisijungus → APPROVED | I |
| TS38 | Administratorius blokuoja: negali prisijungti, PAID rezervacijos galioja; atblokavus draudimas lieka | I, E |
| TS39 | Rolės: klientas negali atidaryti `/restoranas/*` ir `/admin/*`, darbuotojas nemato kito restorano duomenų | I, E |
| TS40 | Dienos suvestinė: kiekiai ir pajamos teisingi | I, E |
| TS41 | Cron endpoint be slapto rakto → 401 | I |
| TS42 | PWA: manifestas pasiekiamas, service worker registruojamas, `/offline` rodomas be ryšio | E |
| TS43 | Sąsaja 360 px pločio ekrane be horizontalaus slinkimo pagrindiniuose languose | E |
| TS44 | Rankinis Stripe testavimo režimo scenarijus (tikra Payment Element forma, refund, transfer) | R |

---

## 8. Nemokamas diegimas internete

Visi pasirinkti paslaugų teikėjai turi nemokamus planus. Nemokami planai keičiasi, todėl prieš diegiant `docs/diegimas.md` reikia patikrinti dabartines sąlygas. Regionas – ES (Frankfurtas), kaip reikalauja DG2.

| Kam | Paslauga | Pastabos |
|---|---|---|
| Kodas, CI | GitHub, GitHub Actions | Viešai saugyklai Actions neriboti, privačiai – mėnesio minučių limitas |
| Programa (Docker) | Render Web Service (Free), regionas Frankfurt | Diegia iš `Dockerfile` (DG2, TR5). Po ~15 min. be užklausų „užmiega“, pirmas atidarymas lėtesnis; cron kas minutę jį palaiko budrų |
| PostgreSQL | Supabase (Free), regionas Frankfurt | Nemokamas projektas pristabdomas po savaitės be veiklos; cron tai neleidžia |
| Nuotraukos | Supabase Storage (S3 suderinama) | Viešas „bucket“ `offer-photos` |
| Mokėjimai | Stripe testavimo režimas | Nemokamas; tikri pinigai nenaudojami. Įjungti Connect |
| El. paštas | Resend (Free) | Be savo domeno siunčiama tik iš `onboarding@resend.dev` ir tik į savo paskyros el. paštą. Demonstracijai to užtenka arba patvirtinkite domeną |
| Laiko užduotys | cron-job.org (nemokamai) | Kas minutę `POST https://<app>/api/cron/tick` su antrašte `Authorization: Bearer <CRON_SECRET>` |
| Žemėlapis, geokodavimas | OpenStreetMap, Nominatim | Nemokami; laikytis naudojimo taisyklių (User-Agent, ≤ 1 užklausa per sekundę, nuoroda į OSM autorius) |

Alternatyva, jei Docker nereikalingas: Vercel (Hobby) ir Neon. Tačiau Vercel nemokamas cron veikia tik kartą per parą, todėl vis tiek reikėtų cron-job.org, ir tai nebeatitiktų D2 DG2 (Docker).

### 8.1. Žingsniai (Claude Code juos išsamiai aprašo `docs/diegimas.md`)

1. **GitHub:** įkelti kodą į `main`, įsitikinti, kad CI žalias.
2. **Supabase:**
   1. Sukurti projektą (Frankfurt) ir užsirašyti DB slaptažodį.
   2. Settings → Database → Connection string:
      - `DATABASE_URL` – „Transaction pooler“ (6543 prievadas, pridėti `?pgbouncer=true&connection_limit=1`);
      - `DIRECT_URL` – „Session pooler“ (5432 prievadas) migracijoms.
      - Tiesioginis ryšys veikia tik per IPv6, todėl naudoti pooler. Prisma `datasource` turi `directUrl = env("DIRECT_URL")`.
   3. Storage → New bucket `offer-photos` (public); S3 raktai iš Storage → Settings.
3. **Stripe:**
   1. Sukurti paskyrą, likti testavimo režime, įjungti Connect (Express).
   2. Developers → API keys: `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
   3. Webhook (įdiegus programą) į `https://<app>/api/webhooks/stripe` su įvykiais:
      - `payment_intent.succeeded`;
      - `payment_intent.payment_failed`;
      - `payment_intent.canceled`;
      - `refund.updated`;
      - `charge.refunded`;
      - `account.updated`.
   4. Webhook slaptas raktas → `STRIPE_WEBHOOK_SECRET`.
4. **Resend:** API raktas → `RESEND_API_KEY`, `EMAIL_FROM`.
5. **Render:**
   1. New → Web Service → prijungti GitHub saugyklą, Runtime: Docker, Region: Frankfurt, Plan: Free.
   2. Įvesti visus aplinkos kintamuosius iš `.env.example`:
      - `AUTH_SECRET` (`openssl rand -base64 32`);
      - `APP_URL`;
      - `CRON_SECRET`;
      - `COMMISSION_PERCENT`;
      - `PAYMENT_PROVIDER=stripe`, `EMAIL_PROVIDER=resend`, `GEOCODER=nominatim`;
      - `NOMINATIM_USER_AGENT`.
   3. Health check path: `/api/health`.
   4. Settings → Deploy Hook nukopijuoti į GitHub Secrets kaip `RENDER_DEPLOY_HOOK`, o Render automatinį diegimą išjungti, kad diegtų tik po žalio CI.
6. **Pirmas paleidimas:** migracijos vyksta automatiškai starto metu. Vieną kartą vietoje su `DIRECT_URL` paleisti:
   - `npm run create-admin -- --email ... --password ...`;
   - neprivaloma: `npm run db:seed:demo`.
7. **cron-job.org:** sukurti užduotį kas 1 min. su metodu POST ir antrašte. Patikrinti, kad atsako 200.
8. **Patikra:**
   - atidaryti `https://<app>.onrender.com`;
   - užsiregistruoti restoranu ir patvirtinti administratoriumi;
   - susieti Stripe testinę paskyrą;
   - paskelbti pasiūlymą;
   - kitoje naršyklėje užsiregistruoti klientu, rezervuoti ir apmokėti kortele `4242 4242 4242 4242`;
   - patikrinti kodą;
   - telefone įdiegti PWA.
9. **HTTPS** (DG6) Render suteikia automatiškai, galima prijungti savo domeną.
10. **Atsarginės kopijos** (PT2): Supabase Free kasdienių kopijų nesaugo. Pridėti GitHub Actions `backup.yml`, kuris kas parą daro `pg_dump` ir saugo kaip artefaktą 30 dienų (privačioje saugykloje).

### 8.2. Vietinis paleidimas (įtraukti į README)

```bash
git clone <repo> && cd <repo>
cp .env.example .env          # numatytai PAYMENT_PROVIDER=fake, EMAIL_PROVIDER=fake, GEOCODER=fake
docker compose up             # programa http://localhost:3000 ir PostgreSQL
# arba be Docker programai:
docker compose up db -d && npm install && npx prisma migrate dev && npm run db:seed && npm run dev
npm test                      # Vitest
npx playwright install chromium && npm run test:e2e
```

Su tikru Stripe vietoje: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`, o gautą `whsec_...` įrašyti į `.env`.

---

## 9. Kas laikoma baigta

- Veikia visi 21 panaudos atvejis iš D2 ir visos būsenų perėjimų taisyklės iš D3 (5–9 pav.).
- Langai atitinka D3 maketus (`docs/maketai/`).
- `docs/testavimas/scenarijai.md` ir testai: visi automatiniai testai praeina CI, `src/server/**` padengimas ≥ 80 %.
- PWA įdiegiama telefone ir kompiuteryje, `/offline` veikia.
- Sistema veikia internete nemokamuose planuose pagal 8 skyrių, o `docs/diegimas.md` leidžia kitam žmogui ją įdiegti nuo nulio.
- `README.md`, `docs/sprendimai.md`, `docs/pwa.md`, `docs/diegimas.md` ir `docs/testavimas/` užpildyti lietuviškai.
