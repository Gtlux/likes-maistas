import { randomUUID } from "node:crypto";

import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// PWA (9 etapas): service worker surenkamas tik gamybai – kūrimo metu talpykla trukdytų
const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  // Grįžus ryšiui puslapis neperkraunamas automatiškai – kad nedingtų įvesti formos duomenys
  reloadOnOnline: false,
  additionalPrecacheEntries: [{ url: "/offline", revision: randomUUID() }],
});

const nextConfig: NextConfig = {
  // Docker atvaizdui (DG5): .next/standalone su server.js
  output: "standalone",
  // Nuotraukos įkeliamos per serverio veiksmą: iki 5 MB failas + formos duomenys
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // sharp – natūralus modulis, nekompiliuojamas į paketą
  serverExternalPackages: ["sharp"],
  // Skydelių pradžia – HTTP nukreipimas, kad šoninis meniu iškart pažymėtų tinkamą punktą
  async redirects() {
    return [
      { source: "/restoranas", destination: "/restoranas/pasiulymai", permanent: false },
      { source: "/admin", destination: "/admin/restoranai", permanent: false },
    ];
  },
};

export default withSerwist(withNextIntl(nextConfig));
