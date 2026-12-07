/**
 * Demonstraciniai pasiūlymai pristatymui: kiekvienam patvirtintam restoranui sukuria po kelis pasiūlymus
 * šiandienai ir rytojui (atsiėmimas 18:00–21:00 Vilniaus laiku). Restoranai be išmokų sąskaitos praleidžiami,
 * nes jie pasiūlymų skelbti negali (R13). Vartotojų ir restoranų nekuria – naudoja esamus.
 *
 * Naudojimas (DATABASE_URL – DB, į kurią įkeliama; Supabase atveju „Session pooler“, 5432 prievadas):
 *   npm run db:demo-offers                         – šiandien ir rytoj, 18:00–21:00
 *   npm run db:demo-offers -- --dry-run            – tik parodo, ką sukurtų
 *   npm run db:demo-offers -- --days 0 --from 17:00 --to 22:00
 *
 * Skriptą galima leisti kelis kartus: jau esantis to paties restorano pasiūlymas tuo pačiu pavadinimu ir
 * atsiėmimo pradžia antrą kartą nekuriamas. Nuotraukos – statiniai failai `public/demo/*.webp`.
 * Pranešimai apie naujus pasiūlymus (R30) nesiunčiami.
 */
import { parseArgs } from "node:util";

import { Prisma, PrismaClient, RestaurantType } from "@prisma/client";

import { formatDate, localInputToDate } from "../src/lib/format";

type DemoOffer = {
  title: string;
  description: string;
  photo: string;
  allergens: string;
  quantity: number;
  originalPrice: number;
  discountPrice: number;
};

const OFFERS: Record<string, DemoOffer> = {
  kepiniai: {
    title: "Kepinių rinkinys",
    description: "Šiandien iškepti bandelės ir batonas. Dėžutėje – apie 1 kg kepinių.",
    photo: "kepiniai",
    allergens: "GLUTEN,MILK,EGGS",
    quantity: 6,
    originalPrice: 9,
    discountPrice: 3.5,
  },
  pyragas: {
    title: "Obuolių pyrago gabaliukai",
    description: "Keturi naminio obuolių pyrago gabaliukai.",
    photo: "pyragas",
    allergens: "GLUTEN,MILK,EGGS",
    quantity: 4,
    originalPrice: 8,
    discountPrice: 3,
  },
  keksiukai: {
    title: "Šokoladiniai keksiukai",
    description: "Trys šokoladiniai keksiukai, iškepti šiandien ryte.",
    photo: "keksiukai",
    allergens: "GLUTEN,MILK,EGGS",
    quantity: 5,
    originalPrice: 6,
    discountPrice: 2.5,
  },
  sumustiniai: {
    title: "Sumuštinių rinkinys",
    description: "Du sumuštiniai su sūriu, kumpiu ir daržovėmis.",
    photo: "sumustiniai",
    allergens: "GLUTEN,MILK",
    quantity: 5,
    originalPrice: 7,
    discountPrice: 2.8,
  },
  salotos: {
    title: "Salotų dėžutė",
    description: "Šviežios salotos su pomidorais ir fetos sūriu.",
    photo: "salotos",
    allergens: "MILK",
    quantity: 4,
    originalPrice: 6.5,
    discountPrice: 2.5,
  },
  sriuba: {
    title: "Dienos sriuba",
    description: "Moliūgų sriuba (0,5 l) su skrebučiais.",
    photo: "sriuba",
    allergens: "GLUTEN,MILK",
    quantity: 6,
    originalPrice: 5,
    discountPrice: 2,
  },
};

const BY_TYPE: Record<RestaurantType, (keyof typeof OFFERS)[]> = {
  BAKERY: ["kepiniai", "pyragas", "keksiukai"],
  CAFE: ["sumustiniai", "salotos", "keksiukai"],
  RESTAURANT: ["sriuba", "salotos", "sumustiniai"],
  SHOP: ["kepiniai", "sumustiniai", "salotos"],
};

async function main() {
  const { values } = parseArgs({
    options: {
      days: { type: "string", default: "0,1" },
      from: { type: "string", default: "18:00" },
      to: { type: "string", default: "21:00" },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const days = values.days.split(",").map(Number);
  if (
    days.some((d) => !Number.isInteger(d) || d < 0) ||
    !/^\d{2}:\d{2}$/.test(values.from) ||
    !/^\d{2}:\d{2}$/.test(values.to)
  ) {
    console.error("Naudojimas: npm run db:demo-offers -- [--days 0,1] [--from 18:00] [--to 21:00] [--dry-run]");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const restaurants = await prisma.restaurant.findMany({
      // Kaip `canPublish`: skelbti gali tik patvirtintas restoranas su išmokų sąskaita (R13).
      where: { status: "APPROVED", payoutAccountId: { not: null }, account: { status: "ACTIVE" } },
      orderBy: { id: "asc" },
    });
    if (restaurants.length === 0) {
      console.log("Patvirtintų restoranų su išmokų sąskaita nėra – pasiūlymų nesukurta.");
      return;
    }

    let created = 0;
    let skipped = 0;
    const now = new Date();
    for (const day of days) {
      const date = formatDate(new Date(now.getTime() + day * 86_400_000));
      const pickupStart = localInputToDate(`${date}T${values.from}`)!;
      const pickupEnd = localInputToDate(`${date}T${values.to}`)!;
      if (pickupEnd <= now) {
        console.log(`${date}: atsiėmimo laikas jau praėjęs – praleidžiama.`);
        continue;
      }
      for (const r of restaurants) {
        for (const key of BY_TYPE[r.type]) {
          const o = OFFERS[key];
          const exists = await prisma.offer.findFirst({
            where: { restaurantId: r.id, title: o.title, pickupStart },
            select: { id: true },
          });
          if (exists) {
            skipped++;
            continue;
          }
          console.log(
            `${values["dry-run"] ? "[bandymas] " : ""}${date} ${values.from}–${values.to}  ${r.name}: ${o.title}`,
          );
          if (values["dry-run"]) continue;
          await prisma.offer.create({
            data: {
              restaurantId: r.id,
              title: o.title,
              description: o.description,
              photoUrl: `/demo/${o.photo}.webp`,
              allergens: o.allergens,
              quantity: o.quantity,
              remainingQuantity: o.quantity,
              originalPrice: new Prisma.Decimal(o.originalPrice),
              discountPrice: new Prisma.Decimal(o.discountPrice),
              pickupStart,
              pickupEnd,
            },
          });
          created++;
        }
      }
    }
    console.log(`Sukurta: ${created}, jau buvo: ${skipped}. Restoranų: ${restaurants.length}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
