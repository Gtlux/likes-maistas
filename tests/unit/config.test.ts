import { describe, expect, it } from "vitest";

import { parseConfig } from "@/lib/config";

const base = { AUTH_SECRET: "x".repeat(32), CRON_SECRET: "cron-secret", DATABASE_URL: "postgresql://a/b" };

describe("konfigūracija (DG7, TR2)", () => {
  it("numatytosios reikšmės", () => {
    const c = parseConfig(base);
    expect(c.COMMISSION_PERCENT).toBe(10);
    expect(c.APP_TIMEZONE).toBe("Europe/Vilnius");
    expect(c.APP_CURRENCY).toBe("EUR");
    expect(c.PAYMENT_PROVIDER).toBe("fake");
  });

  it("trūkstami privalomi kintamieji – aiški klaida", () => {
    expect(() => parseConfig({})).toThrow(/AUTH_SECRET/);
  });

  it("stripe reikalauja raktų", () => {
    expect(() => parseConfig({ ...base, PAYMENT_PROVIDER: "stripe" })).toThrow(/STRIPE_SECRET_KEY/);
  });

  it("tuščios eilutės laikomos nenurodytomis", () => {
    const c = parseConfig({ ...base, STRIPE_SECRET_KEY: "" });
    expect(c.STRIPE_SECRET_KEY).toBeUndefined();
  });
});
