import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig, devices } from "@playwright/test";

// Testai ir serveris naudoja tą pačią DB (netikri laiškai skaitomi iš `bandomieji_laiškai`).
if (existsSync(".env")) loadEnvFile(".env");

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "off",
    locale: "lt-LT",
    timezoneId: "Europe/Vilnius",
    // Neprivaloma: jau įdiegtos Chromium naršyklės kelias (pvz. /opt/pw-browsers/chromium).
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "kompiuteris", use: { ...devices["Desktop Chrome"] } },
    // Mobilus ekranas nuo 360 px (IR3)
    {
      name: "mobilus-360",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    // CI naudoja sukompiliuotą programą, vietoje – kūrimo serverį.
    command: process.env.CI ? "node --env-file-if-exists=.env .next/standalone/server.js" : `npm run dev -- -p ${PORT}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      PORT: String(PORT),
      APP_URL: baseURL,
      // E2E testai daug kartų jungiasi iš to paties IP – ribotuvą tikrina integraciniai testai.
      RATE_LIMIT_ENABLED: "false",
      PAYMENT_PROVIDER: "fake",
      EMAIL_PROVIDER: "fake",
      GEOCODER: "fake",
      IMAGE_STORAGE: "local",
    },
  },
});
