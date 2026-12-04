# PWA (progresyvioji žiniatinklio programa)

Platforma – ta pati interneto sistema, kurią galima įsidiegti telefone ar kompiuteryje kaip programėlę (D2 PR1: atskiros mobiliosios programėlės nekuriamos).

## Sudėtis

| Dalis             | Failas                                          | Paskirtis                                                                                                        |
| ----------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Manifestas        | `src/app/manifest.ts` → `/manifest.webmanifest` | Pavadinimas, `start_url: "/"`, `display: "standalone"`, spalva `#2f8a4c`, piktogramos 192, 512 ir „maskable“ 512 |
| Piktogramos       | `public/icons/*`                                | Sugeneruotos komanda `node scripts/generate-icons.mjs` iš `public/icons/icon.svg`                                |
| Service worker    | `src/app/sw.ts` → `public/sw.js`                | Surenkamas `npm run build` metu (`@serwist/next`); kūrimo režime (`npm run dev`) išjungtas                       |
| Puslapis be ryšio | `src/app/offline/page.tsx` → `/offline`         | Statinis, išsaugomas iš anksto; rodo išsaugotus atsiėmimo kodus                                                  |
| Kodų kopija       | `src/lib/offline-store.ts`                      | `localStorage` raktas `likes-maistas:rezervacijos`                                                               |
| Diegimo mygtukas  | `src/components/pwa/install-button.tsx`         | Kliento puslapių apačioje ir skydelių antraštėje                                                                 |
| Ryšio juosta      | `src/components/pwa/offline-banner.tsx`         | „Nėra interneto ryšio“ kliento puslapiuose                                                                       |

## Talpyklos taisyklės

| Užklausos                                                                                                      | Strategija                                                                    |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `/_next/static/*`, `/icons/*`, šriftai, stiliai, skriptai                                                      | Pirma talpykla (CacheFirst, 30 d., iki 200 įrašų)                             |
| Vieši puslapiai: `/`, `/pasiulymai/<id>`, `/taisykles`, `/privatumas`                                          | Pirma tinklas (NetworkFirst, 5 s), be ryšio – paskutinė kopija (7 d., iki 50) |
| Kiti puslapiai (rezervacijos, paskyra, pranešimai, restorano ir administratoriaus skydeliai)                   | Tik tinklas; be ryšio – `/offline`                                            |
| `/api/*` (taip pat prisijungimas, Stripe webhook'ai, nuotraukos), svetimi adresai (Stripe, žemėlapio plytelės) | Tik tinklas, niekada nekešuojama                                              |

Asmeniniai puslapiai service worker'io talpykloje nesaugomi. Atsiėmimo kodas be ryšio pasiekiamas taip:

1. Atidarius „Mano rezervacijas“ su internetu, apmokėtų rezervacijų pavadinimas, restoranas, adresas, atsiėmimo laikas ir kodas įrašomi į `localStorage`.
2. Be ryšio bet kuris asmeninis puslapis (pvz. „Mano rezervacijos“) rodo `/offline` su šiais kodais.
3. Atsijungus arba ištrynus paskyrą kopija išvaloma; kartu išvaloma ir viešų puslapių talpykla (`puslapiai`), nes jų antraštėje būna vartotojo vardas.

## Diegimas į įrenginį

- **Chrome, Edge (Android, kompiuteris):** puslapio apačioje mygtukas „Įdiegti programėlę“ (įvykis `beforeinstallprompt`) arba adreso juostos piktograma „Įdiegti“.
- **iPhone, iPad (Safari):** mygtukas „Įdiegti programėlę“ parodo instrukciją: „Bendrinti“ → „Į pradžios ekraną“.
- Įdiegtoje programėlėje mygtukas nerodomas.

Service worker veikia tik per HTTPS (arba `localhost`).

## Patikra

- Automatiniai testai: `e2e/pwa.spec.ts` (TS42) – manifestas ir piktogramos, service worker registracija, API ir asmeninių puslapių nebuvimas talpykloje, `/offline` su kodu be ryšio, kopijos išvalymas atsijungus; `tests/unit/pwa.test.ts` – viešų puslapių sąrašas.
- Chrome diegimo sąlygos: `npm run build && npm start`, Chrome DevTools → Application → Manifest – klaidų nėra, rodomas „Install“. Tą patį automatiškai tikrina CDP komanda `Page.getInstallabilityErrors` (9 etape grąžino tuščią sąrašą).
- Lighthouse: nuo 12 versijos atskiros PWA kategorijos nebėra; diegimo sąlygos tikrinamos DevTools „Application“ skiltyje, o Lighthouse naudojamas našumui ir prieinamumui.
- Rankinė patikra: DevTools → Network → „Offline“, atidaryti „Mano rezervacijos“ – rodomas `/offline` su kodu.
