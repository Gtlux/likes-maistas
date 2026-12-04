# Galutinė peržiūra pagal D2, D3 ir maketus

Peržiūra atlikta baigus 11 etapą (2026-12-04). Tikrinta, ar programa atitinka D2 panaudos atvejus ir reikalavimus, D3 gyvavimo ciklus ir `docs/maketai/` langus. Rasti neatitikimai ištaisyti tame pačiame įraše; tai, kas lieka, – skyriuje „Žinomi trūkumai“.

## Panaudos atvejai (D2 PA1–PA21)

| PA   | Pavadinimas                        | Scenarijai            | Būsena                                                                     |
| ---- | ---------------------------------- | --------------------- | -------------------------------------------------------------------------- |
| PA1  | Registruotis kaip klientas         | TS01, TS02            | Atitinka                                                                   |
| PA2  | Registruotis kaip restoranas       | TS08, TS10            | Atitinka (taisyklių tekstas papildytas, žr. S115)                          |
| PA3  | Peržiūrėti pasiūlymus              | TS15, TS16            | Atitinka                                                                   |
| PA4  | Prisijungti                        | TS03, TS04, TS05      | Atitinka                                                                   |
| PA5  | Valdyti paskyrą                    | TS06, TS07            | Atitinka                                                                   |
| PA6  | Valdyti pranešimų nustatymus       | TS33, TS36            | Atitinka                                                                   |
| PA7  | Rezervuoti pasiūlymą               | TS16–TS19             | Atitinka                                                                   |
| PA8  | Apmokėti rezervaciją               | TS17, TS20–TS22, TS44 | Atitinka (TS44 – rankinis, po diegimo)                                     |
| PA9  | Peržiūrėti savo rezervacijas       | TS17                  | Atitinka                                                                   |
| PA10 | Rodyti atsiėmimo kodą              | TS17                  | Ištaisyta: kodo lange trūko detalių (S114)                                 |
| PA11 | Atšaukti rezervaciją               | TS25                  | Atitinka                                                                   |
| PA12 | Grąžinti pinigus                   | TS25, TS30, TS44      | Atitinka                                                                   |
| PA13 | Paskelbti pasiūlymą                | TS12, TS13            | Atitinka                                                                   |
| PA14 | Redaguoti pasiūlymą                | TS14                  | Atitinka                                                                   |
| PA15 | Atšaukti pasiūlymą                 | TS26                  | Atitinka                                                                   |
| PA16 | Patikrinti atsiėmimo kodą          | TS28                  | Atitinka                                                                   |
| PA17 | Peržiūrėti dienos suvestinę        | TS40                  | Atitinka                                                                   |
| PA18 | Patvirtinti restorano registraciją | TS09                  | Atitinka                                                                   |
| PA19 | Pašalinti pasiūlymą                | TS27                  | Atitinka                                                                   |
| PA20 | Blokuoti paskyrą                   | TS38                  | Atitinka                                                                   |
| PA21 | Peržiūrėti pranešimus              | TS35                  | Atitinka; restorano ir administratoriaus viršutinė juosta papildyta (S116) |

Papildomai patikrinta: paieškos filtrai (kaina, atsiėmimo laikas), visi 16 D2 6.2 pranešimų tipų, prisijungimų žurnalas, skelbimo sąlyga (patvirtintas restoranas + išmokų sąskaita), OSM priskyrimas žemėlapyje.

## Gyvavimo ciklai (D3 5–9 pav.)

| Esybė       | Patikrinti perėjimai                                                                                                                                                                                           | Būsena   |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Pasiūlymas  | ACTIVE ↔ SOLD_OUT (rezervacija, atšaukimas, nepavykęs mokėjimas, kiekio padidinimas); redaguojama tik ACTIVE / SOLD_OUT; CLOSED pagal laiką; CANCELLED / REMOVED su grąžinimais; galutinės būsenos nekeičiamos | Atitinka |
| Rezervacija | PENDING → PAID (kodas) arba FAILED (10 min., atmetimas, atšaukimas, pasiūlymas atšauktas) su kiekio grąžinimu; PAID → COMPLETED / CANCELLED (su grąžinimu) / NO_SHOW (be grąžinimo)                            | Atitinka |
| Mokėjimas   | laukiama → sėkmingas / nepavykęs; išmoka per `išmokos_būsena`; grąžinimas, kartojimas kas 15 min., po 3 bandymų – administratoriui                                                                             | Atitinka |
| Restoranas  | laukia → patvirtintas / atmestas (su priežastimi, laiškas); patvirtintas → neaktyvus po 12 mėn.; prisijungus – vėl patvirtintas; atmestas pakeičiamas nauja registracija                                       | Atitinka |
| Paskyra     | nepatvirtinta → aktyvi; užrakinimas 15 min. po 5 bandymų; blokuojama tik aktyvi, atblokuojama tik užblokuota; rezervavimo draudimas išlieka (istorijos žymė H); ištrynimas – nuasmeninimas                     | Atitinka |

## Maketai (`docs/maketai/`)

| Maketas   | Langas                      | Būsena                                                        |
| --------- | --------------------------- | ------------------------------------------------------------- |
| wfk1      | Prisijungimas, registracija | Atitinka                                                      |
| wfk2      | Pasiūlymų paieška           | Atitinka                                                      |
| wfk3      | Pasiūlymo informacija       | Atitinka                                                      |
| wfk4      | Apmokėjimas, kodas          | Atitinka (tikrinta TS17 E2E testu, be ekrano nuotraukos)      |
| wfk5      | Mano rezervacijos           | Atitinka                                                      |
| wfk6      | Pranešimai, paskyra         | Atitinka                                                      |
| wfr       | Restorano registracija      | Atitinka                                                      |
| wf5–wf9   | Restorano langai            | Ištaisyta: viršutinėje juostoje trūko „Pranešimai (n)“ (S116) |
| wf10–wf12 | Administratoriaus langai    | Ištaisyta: kaip wf5–wf9                                       |

Spalvos skiriasi nuo pilkų maketų (žalias pagrindinis mygtukas, raudoni negrįžtami veiksmai patvirtinimo languose – IR4). Sąrašų mygtukai „Atšaukti“, „Pašalinti“, „Užblokuoti“ tik atidaro patvirtinimo langą, todėl lieka neutralūs, kaip maketuose (S117).

## Peržiūroje rasta klaida

**Atsijungus sesija kartais likdavo.** Middleware kiekvienoje užklausoje atnaujina sesijos slapuką. Jei RSC perėjimas ar išankstinis įkėlimas buvo išsiųstas prieš atsijungimą, o atsakymas grįžo po jo, ištrintas slapukas vėl atsirasdavo. Klaidą išryškino restorano ir administratoriaus antraštės pakeitimas (TS09–TS10 360 px ekrane kartodavosi 3 iš 4 kartų). Ištaisyta: slapukas atnaujinamas tik įkeliant visą puslapį (S118). Po pataisymo testas praėjo 6 iš 6 kartų, visas E2E rinkinys – be klaidų.

## Žinomi trūkumai

1. **PP4** (administratorius informuojamas apie kritines klaidas) įgyvendintas tik nepavykusiems grąžinimams. Kitos netikėtos klaidos rašomos į žurnalą (TS46), bet pranešimas nesiunčiamas: D3 pranešimų tipų sąraše tokio tipo nėra, o planas jo nenumato.
2. **Atsiėmimo kodo unikalumas** tikrinamas programoje transakcijos viduje (tarp to paties restorano apmokėtų rezervacijų), ne DB apribojimu – D3 ER modelyje unikalumo indekso nėra.
3. **CI** dar nė karto nevykdytas: `ci.yml` paleidžiamas į `main` šaką arba PR, o saugykloje yra tik darbinė šaka.
4. **Diegimas** neatliktas: reikia Supabase, Render, Stripe, Resend paskyrų (`docs/diegimas.md`); po jo – `npm run smoke` ir rankiniai D09–D16, TS44.
