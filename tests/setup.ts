import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";

// Vietoje kintamieji skaitomi iš .env; CI juos nustato pats.
if (existsSync(".env")) loadEnvFile(".env");

// Integraciniai testai visada naudoja atskirą testinę DB.
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.DIRECT_URL = process.env.TEST_DATABASE_URL;
}
process.env.PAYMENT_PROVIDER = "fake";
process.env.EMAIL_PROVIDER = "fake";
process.env.GEOCODER = "fake";
process.env.IMAGE_STORAGE = "local";
