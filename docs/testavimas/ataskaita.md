# Testavimo ataskaita

Data: 2026-12-04. Aplinka: Node.js 22, PostgreSQL 16, Vitest 5.1, Playwright 1.65 (Chromium), išorinės paslaugos – `fake`.

## Scenarijai

Scenarijų sąrašas – `docs/testavimas/scenarijai.md`.

| Rodiklis                  | Skaičius                                       |
| ------------------------- | ---------------------------------------------- |
| Scenarijų iš viso         | 49 (TS01–TS44 iš plano ir TS45–TS49 papildomi) |
| Automatizuota             | 48 (98 %)                                      |
| Rankiniai                 | 1 (TS44 – tikras Stripe testavimo režimas)     |
| Su unit testais           | 11                                             |
| Su integraciniais testais | 41                                             |
| Su E2E testais            | 28                                             |

Vienas scenarijus dažnai tikrinamas keliais lygiais (pvz. TS17 – servisas, serverio veiksmas ir naršyklė).

## Automatinių testų rezultatai

| Rinkinys                                                   | Failai | Testai | Rezultatas                |
| ---------------------------------------------------------- | ------ | ------ | ------------------------- |
| Vitest unit (`tests/unit`)                                 | 10     | 56     | ✓ visi praėjo             |
| Vitest integraciniai (`tests/integration`)                 | 10     | 139    | ✓ visi praėjo             |
| Playwright E2E (`e2e`, 2 projektai: kompiuteris ir 360 px) | 9      | 70     | ✓ 67 praėjo, 3 praleisti* |

\* TS43 (360 px langų patikra) vykdomas tik mobilaus ekrano projekte, kompiuterio projekte praleidžiamas sąmoningai.

Paleidimas:

```bash
npm run lint && npm run typecheck
npm run test:coverage
npm run build && CI=1 npm run test:e2e
```

## Padengimas (`npm run test:coverage`)

Tikslas – ≥ 80 % `src/server/**`. Riba įrašyta `vitest.config.mts` (`coverage.thresholds`): jei padengimas mažesnis, komanda nepraeina.

| Sritis                          | Sakiniai | Šakos  | Funkcijos | Eilutės |
| ------------------------------- | -------- | ------ | --------- | ------- |
| `src/server/**`                 | 88,2 %   | 82,5 % | 90,4 %    | 90,0 %  |
| `src/server/**` ir `src/lib/**` | 88,4 %   | 82,1 % | 90,1 %    | 89,9 %  |

Eilučių padengimas pagal modulį (`src/server/<modulis>`):

| Modulis                                                 | Eilutės |
| ------------------------------------------------------- | ------- |
| users                                                   | 95,8 %  |
| restaurants                                             | 83,2 %  |
| offers                                                  | 90,5 %  |
| reservations                                            | 97,0 %  |
| payments                                                | 78,3 %  |
| notifications                                           | 92,9 %  |
| admin                                                   | 89,5 %  |
| bendri (`action.ts`, `cron.ts`, `once.ts`, `errors.ts`) | 93,6 %  |

Nepadengta daugiausia tikrų išorinių paslaugų realizacijos, kurių automatiniai testai sąmoningai nekviečia (naudojamos `fake`): `payments/provider/stripe.ts`, `payments/payout-accounts.ts` (Stripe Connect), `restaurants/geocoder.ts` (Nominatim), `offers/storage/supabase.ts`, `notifications/email/resend.ts`. Stripe dalį tikrina rankinis scenarijus TS44.

## Rankiniai scenarijai

| ID   | Data | Rezultatas | Pastabos                                                                                                     |
| ---- | ---- | ---------- | ------------------------------------------------------------------------------------------------------------ |
| TS44 | –    | Neatliktas | Reikia Stripe testavimo raktų ir `stripe listen`; žingsniai – `stripe-rankinis.md`. Atliekamas diegimo etape |

## Dūmų patikra (11 etapas)

| Aplinka                                                      | Data       | D01–D08 (`npm run smoke`)                   | D09–D16 (rankiniai) |
| ------------------------------------------------------------ | ---------- | ------------------------------------------- | ------------------- |
| Vietinis gamybinis surinkimas (`npm run build && npm start`) | 2026-12-04 | ✓ 8 iš 8 (D04 praleista – vietinis adresas) | –                   |
| Internetas (Render)                                          | –          | Neatlikta                                   | Neatlikta           |

Internetinė patikra atliekama įdiegus sistemą pagal `docs/diegimas.md` (reikia Supabase, Stripe, Resend, Render ir cron-job.org paskyrų); rezultatą įrašykite į šią lentelę.

## Pastabos

- Integraciniai testai vykdomi nuosekliai (viena testinė DB), E2E – lygiagrečiai, kiekvienas testas kuria savo duomenis atskiroje vietoje (`uniqueLocation`).
- Serverio veiksmų testai (`actions.test.ts`) imituoja Auth.js sesiją ir Next.js funkcijas (`redirect`, `revalidatePath`, `headers`), o servisai ir DB – tikri.
