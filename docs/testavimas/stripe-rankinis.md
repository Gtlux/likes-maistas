# TS44. Rankinis Stripe testavimo režimo scenarijus

Automatiniai testai naudoja `PAYMENT_PROVIDER=fake`. Šis scenarijus patikrina tikrą Stripe integraciją testavimo režime: Payment Element formą, webhook'us, grąžinimą (refund) ir išmoką (transfer). Pinigai nejuda.

## Pasiruošimas

1. Stripe paskyra testavimo režime („Test mode“). Dashboard → Developers → API keys: nusikopijuokite `sk_test_...` ir `pk_test_...`.
2. Dashboard → Connect: įjunkite Connect (Express paskyros) – reikalinga restorano išmokų sąskaitai.
3. Įdiekite [Stripe CLI](https://docs.stripe.com/stripe-cli) ir prisijunkite: `stripe login`.
4. `.env` faile:

   ```bash
   PAYMENT_PROVIDER=stripe
   STRIPE_SECRET_KEY=sk_test_...
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...   # iš 5 žingsnio
   ```

5. Atskirame terminale persiųskite įvykius ir nusikopijuokite rodomą `whsec_...` į `STRIPE_WEBHOOK_SECRET`:

   ```bash
   stripe listen --forward-to localhost:3000/api/webhooks/stripe
   ```

6. Paleiskite programą (`npm run build && npm start` arba `npm run dev`) ir laiko užduotį: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/cron/tick` (arba `docker compose up` – `cron` paslauga kviečia ją kas minutę).

## Žingsniai

| Nr. | Veiksmas                                                                                                             | Laukiamas rezultatas                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Užregistruokite restoraną, patvirtinkite el. paštą, administratorius patvirtina restoraną                            | Restoranas APPROVED                                                                                                                                               |
| 2   | Restorano darbuotojas: „Restorano duomenys“ → „Susieti Stripe paskyrą“                                               | Atidaromas Stripe Express onboarding. Užpildykite testiniais duomenimis (telefonas `000 000 0000`, SMS kodas `000000`, banko sąskaita `LT12 1000 0111 0100 1000`) |
| 3   | Grįžus į programą                                                                                                    | Sąskaita rodoma kaip susieta; pasiūlymą skelbti galima                                                                                                            |
| 4   | Paskelbkite pasiūlymą (atsiėmimas po 1 val.)                                                                         | Pasiūlymas ACTIVE, matomas paieškoje                                                                                                                              |
| 5   | Klientas rezervuoja 1 vnt. ir apmokėjimo lange įveda kortelę `4242 4242 4242 4242`, bet kokią būsimą datą, CVC `123` | `stripe listen` rodo `payment_intent.succeeded` → 200. Rezervacija PAID, rodomas 6 simbolių kodas, ateina laiškas                                                 |
| 6   | Kitas klientas bando su kortele `4000 0000 0000 0002`                                                                | Forma rodo „Kortelė atmesta“; `payment_intent.payment_failed` → rezervacija FAILED, kiekis grąžintas                                                              |
| 7   | Klientas „Mano rezervacijose“ atšaukia 5 žingsnio rezervaciją (iki atsiėmimo pradžios)                               | Rezervacija CANCELLED, mokėjimas REFUNDED. Stripe Dashboard → Payments: mokėjimas „Refunded“                                                                      |
| 8   | Nauja rezervacija su `4242…`, atsiėmimo metu darbuotojas įveda kodą „Kodo patikrinimas“ lange ir patvirtina išdavimą | Rezervacija COMPLETED                                                                                                                                             |
| 9   | Paleiskite laiko užduotį (`/api/cron/tick`)                                                                          | Mokėjimo išmoka PAID; Stripe Dashboard → Connect → restorano paskyra: „Transfer“ lygus sumai minus komisinis (`COMMISSION_PERCENT`, numatyta 10 %)                |
| 10  | `stripe events resend <evt_id>` 5 žingsnio įvykiui                                                                   | Atsakymas 200, būsena nesikeičia (įvykis apdorojamas vieną kartą)                                                                                                 |
| 11  | `curl -X POST localhost:3000/api/webhooks/stripe -d '{}'`                                                            | 400 – neteisingas parašas                                                                                                                                         |

## Rezultato įrašymas

Įrašykite datą, Stripe API versiją ir kiekvieno žingsnio rezultatą (✓ / ✗ su pastaba) į `docs/testavimas/ataskaita.md` skyrių „Rankiniai scenarijai“.
