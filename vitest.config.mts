import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig nurodo `jsx: preserve` (Next.js); testams (el. laiškų šablonai) JSX verčiamas čia
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    tsconfigPaths: true,
    alias: { "server-only": fileURLToPath(new URL("./tests/helpers/server-only.ts", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Integraciniai testai dalijasi viena testine DB, todėl failai vykdomi nuosekliai.
    fileParallelism: false,
    coverage: {
      provider: "v8",
      include: ["src/server/**", "src/lib/**"],
      reporter: ["text", "html"],
    },
  },
});
