/// <reference lib="webworker" />
/**
 * Service worker (9 etapas, Serwist). Kompiliuojamas į `public/sw.js` tik gamybinio surinkimo metu.
 *
 * - statiniai failai ir šriftai – pirma iš talpyklos (CacheFirst);
 * - vieši puslapiai (pradžia, pasiūlymo kortelė, taisyklės, privatumas) – pirma tinklas, be ryšio – kopija;
 * - kiti puslapiai (paskyra, rezervacijos, skydeliai) – tik tinklas: asmeniniai duomenys nesaugomi;
 * - API, prisijungimas, Stripe, webhook'ai – niekada nekešuojami;
 * - nepavykus atidaryti puslapio rodomas iš anksto išsaugotas `/offline`.
 */
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist } from "serwist";

import { PAGE_CACHE, isPublicPage } from "@/lib/pwa";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Numatytosios Serwist taisyklės (`defaultCache`) nenaudojamos – jos kešuotų ir API, ir RSC atsakymus.
const DAY = 24 * 60 * 60;

const runtimeCaching: RuntimeCaching[] = [
  {
    // Svetimi adresai (Stripe, žemėlapio plytelės) ir visas API – tik tinklas
    matcher: ({ url, sameOrigin }) => !sameOrigin || url.pathname.startsWith("/api/"),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ url, request }) =>
      url.pathname.startsWith("/_next/static/") ||
      url.pathname.startsWith("/icons/") ||
      request.destination === "font" ||
      request.destination === "style" ||
      request.destination === "script",
    handler: new CacheFirst({
      cacheName: "statiniai",
      plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 30 * DAY })],
    }),
  },
  {
    matcher: ({ url, request }) => request.mode === "navigate" && isPublicPage(url.pathname),
    handler: new NetworkFirst({
      cacheName: PAGE_CACHE,
      networkTimeoutSeconds: 5,
      plugins: [new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 7 * DAY })],
    }),
  },
  {
    // Kiti puslapiai ir RSC užklausos – tik tinklas (be ryšio – `/offline`)
    matcher: () => true,
    handler: new NetworkOnly(),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching,
  fallbacks: {
    entries: [{ url: "/offline", matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();
