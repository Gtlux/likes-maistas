import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { resetDatabase } from "../helpers/db";

beforeAll(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("DB schema su lietuviškais pavadinimais (3 skyrius)", () => {
  it("lentelės pavadintos pagal D3 ER", async () => {
    const rows = await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`;
    const names = rows.map((r) => r.tablename);
    for (const t of [
      "vartotojas",
      "restoranas",
      "pasiūlymas",
      "rezervacija",
      "mokėjimas",
      "pranešimas",
      "pranešimų_nustatymai",
      "veiksmų_žurnalas",
    ]) {
      expect(names).toContain(t);
    }
  });

  it("enum reikšmės DB saugomos lietuviškai", async () => {
    const r = await prisma.restaurant.create({
      data: {
        name: "Testas",
        companyCode: "1",
        type: "BAKERY",
        address: "Vilnius",
        lat: 54.68,
        lng: 25.28,
        phone: "+370",
        vmvtNumber: "V1",
        status: "APPROVED",
      },
    });
    await prisma.offer.create({
      data: {
        restaurantId: r.id,
        title: "Pyragas",
        description: "-",
        allergens: "-",
        quantity: 5,
        remainingQuantity: 5,
        originalPrice: 4,
        discountPrice: 2,
        pickupStart: new Date(Date.now() + 3600_000),
        pickupEnd: new Date(Date.now() + 7200_000),
      },
    });
    const [row] = await prisma.$queryRaw<{ būsena: string; likęs_kiekis: number; tipas: string }[]>`
      SELECT p."būsena"::text AS "būsena", p."likęs_kiekis", r."tipas"::text AS "tipas"
      FROM "pasiūlymas" p JOIN "restoranas" r ON r.id = p."restorano_id"`;
    expect(row).toEqual({ būsena: "aktyvus", likęs_kiekis: 5, tipas: "kepykla" });
  });
});
