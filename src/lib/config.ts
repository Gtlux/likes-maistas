import { z } from "zod";

/**
 * Visų aplinkos kintamųjų validacija (DG7, SR8, TR2).
 * Raktai kode nesaugomi – tik čia aprašyti kintamieji iš aplinkos.
 */
const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

export const configSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_URL: z.string().url().default("http://localhost:3000"),
    AUTH_SECRET: z.string().min(16, "AUTH_SECRET turi būti bent 16 simbolių"),
    CRON_SECRET: z.string().min(8, "CRON_SECRET turi būti bent 8 simbolių"),

    APP_COUNTRY: z.string().length(2).default("LT"),
    APP_CURRENCY: z.string().length(3).default("EUR"),
    APP_TIMEZONE: z.string().default("Europe/Vilnius"),
    APP_LOCALE: z.string().default("lt"),
    // Numatytoji paieškos vieta, kai kliento vieta nežinoma (Vilniaus centras)
    APP_DEFAULT_LAT: z.coerce.number().min(-90).max(90).default(54.687157),
    APP_DEFAULT_LNG: z.coerce.number().min(-180).max(180).default(25.279652),

    DATABASE_URL: z.string().min(1),
    DIRECT_URL: optionalString,
    TEST_DATABASE_URL: optionalString,

    COMMISSION_PERCENT: z.coerce.number().min(0).max(100).default(10),
    // Užklausų dažnio ribojimas (R36). Išjungti galima tik E2E testams.
    RATE_LIMIT_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((v) => v === "true"),

    PAYMENT_PROVIDER: z.enum(["fake", "stripe"]).default("fake"),
    EMAIL_PROVIDER: z.enum(["fake", "resend", "brevo"]).default("fake"),
    GEOCODER: z.enum(["fake", "nominatim"]).default("fake"),
    IMAGE_STORAGE: z.enum(["local", "supabase"]).default("local"),

    STRIPE_SECRET_KEY: optionalString,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: optionalString,
    STRIPE_WEBHOOK_SECRET: optionalString,

    RESEND_API_KEY: optionalString,
    BREVO_API_KEY: optionalString,
    EMAIL_FROM: z.string().default("Likusio maisto platforma <onboarding@resend.dev>"),

    NOMINATIM_USER_AGENT: z.string().default("likes-maistas/1.0"),

    S3_ENDPOINT: optionalString,
    S3_REGION: z.string().default("eu-central-1"),
    S3_BUCKET: z.string().default("offer-photos"),
    S3_ACCESS_KEY_ID: optionalString,
    S3_SECRET_ACCESS_KEY: optionalString,
    S3_PUBLIC_URL: optionalString,
    // Vietinė nuotraukų saugykla (IMAGE_STORAGE=local)
    LOCAL_UPLOAD_DIR: optionalString,
  })
  .superRefine((c, ctx) => {
    const need = (cond: boolean, keys: (keyof typeof c)[], why: string) => {
      if (!cond) return;
      for (const k of keys) {
        if (!c[k]) ctx.addIssue({ code: "custom", path: [k], message: `Privaloma, kai ${why}` });
      }
    };
    need(
      c.PAYMENT_PROVIDER === "stripe",
      ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"],
      "PAYMENT_PROVIDER=stripe",
    );
    need(c.EMAIL_PROVIDER === "resend", ["RESEND_API_KEY"], "EMAIL_PROVIDER=resend");
    need(c.EMAIL_PROVIDER === "brevo", ["BREVO_API_KEY"], "EMAIL_PROVIDER=brevo");
    need(
      c.IMAGE_STORAGE === "supabase",
      ["S3_ENDPOINT", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_PUBLIC_URL"],
      "IMAGE_STORAGE=supabase",
    );
  });

export type AppConfig = z.infer<typeof configSchema>;

export function parseConfig(env: Record<string, string | undefined>): AppConfig {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Neteisingi aplinkos kintamieji:\n${lines.join("\n")}`);
  }
  return result.data;
}

let cached: AppConfig | undefined;

/** Konfigūracija skaitoma tingiai, kad `next build` nereikalautų visų paslapčių. */
export function getConfig(): AppConfig {
  cached ??= parseConfig(process.env);
  return cached;
}
