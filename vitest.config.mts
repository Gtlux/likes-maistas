import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig nurodo `jsx: preserve` (Next.js); testams (el. laiškų šablonai) JSX verčiamas čia
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": fileURLToPath(new URL("./tests/helpers/server-only.ts", import.meta.url)),
      // next-auth importuoja `next/server` be plėtinio – Node ESM jo neranda
      "next/server": "next/server.js",
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Integraciniai testai dalijasi viena testine DB, todėl failai vykdomi nuosekliai.
    fileParallelism: false,
    // next-auth verčiamas per Vite, kad galiotų `next/server` pseudonimas (serverio veiksmų testai)
    server: { deps: { inline: ["next-auth"] } },
    coverage: {
      provider: "v8",
      include: ["src/server/**", "src/lib/**"],
      reporter: ["text", "html", "json-summary"],
      // 10 etapas: verslo logikos padengimas ≥ 80 % (npm run test:coverage nepraeina, jei mažiau)
      thresholds: { "src/server/**": { statements: 80, lines: 80, functions: 80, branches: 75 } },
    },
  },
});
