import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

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

export default withNextIntl(nextConfig);
