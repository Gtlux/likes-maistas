import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Docker atvaizdui (DG5): .next/standalone su server.js
  output: "standalone",
};

export default withNextIntl(nextConfig);
