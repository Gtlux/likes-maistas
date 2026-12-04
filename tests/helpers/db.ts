import { prisma } from "@/lib/db";

/** Išvalo visas dalykines lenteles testinėje DB (kviečiama prieš kiekvieną testų failą). */
export async function resetDatabase() {
  if (!process.env.DATABASE_URL?.includes("test")) {
    throw new Error("resetDatabase leidžiama tik testinėje DB (DATABASE_URL turi turėti „test“)");
  }
  await prisma.$executeRawUnsafe(
    `TRUNCATE "veiksmų_žurnalas", "užklausų_ribojimas", "bandomieji_laiškai", "apdoroti_įvykiai", "pranešimas", "pranešimų_nustatymai", "mokėjimas", "rezervacija", "pasiūlymas", "vartotojas", "restoranas" RESTART IDENTITY CASCADE`,
  );
}
