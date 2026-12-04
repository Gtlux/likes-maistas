/**
 * R7: administratorius per sistemą neregistruojamas – jį sukuria kūrėjas:
 *   npm run create-admin -- --email admin@pvz.lt --password "SlaptasSlaptazodis" [--name "Vardas"]
 */
import { parseArgs } from "node:util";

import { prisma } from "../src/lib/db";
import { DomainError } from "../src/server/errors";
import { createAdmin } from "../src/server/users/service";

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, password: { type: "string" }, name: { type: "string" } },
  });
  if (!values.email || !values.password) {
    console.error(
      'Naudojimas: npm run create-admin -- --email <el. paštas> --password <slaptažodis> [--name "Vardas"]',
    );
    process.exit(1);
  }
  try {
    const user = await createAdmin({ email: values.email, password: values.password, name: values.name });
    console.log(`Administratorius sukurtas: ${user.email} (id ${user.id})`);
  } catch (e) {
    if (e instanceof DomainError) {
      console.error(`Klaida: ${JSON.stringify(e.fieldErrors ?? e.code)}`);
      process.exit(1);
    }
    throw e;
  }
}

main().finally(() => prisma.$disconnect());
