import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";

// Vietoje kintamieji skaitomi iš .env; CI juos nustato pats.
if (existsSync(".env")) loadEnvFile(".env");

// Integraciniai testai visada naudoja atskirą testinę DB.
// Vienas ryšys, kaip produkcijoje (Supabase pooler, `connection_limit=1`): užklausa per `prisma`
// transakcijos viduje tada užstringa ir testas nepavyksta (S122).
if (process.env.TEST_DATABASE_URL) {
  const url = new URL(process.env.TEST_DATABASE_URL);
  process.env.DIRECT_URL = url.toString();
  url.searchParams.set("connection_limit", "1");
  process.env.DATABASE_URL = url.toString();
}
process.env.PAYMENT_PROVIDER = "fake";
process.env.EMAIL_PROVIDER = "fake";
process.env.GEOCODER = "fake";
process.env.IMAGE_STORAGE = "local";
