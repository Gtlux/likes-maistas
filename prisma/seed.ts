/**
 * Demonstraciniai duomenys: 1 administratorius, 3 patvirtinti restoranai Vilniuje, 1 laukianti registracija,
 * 2 klientai ir keli pasiūlymai. Visų paskyrų slaptažodis – DEMO_PASSWORD.
 *
 * Naudojimas:
 *   npm run db:seed            – jei DB tuščia, užpildo; jei ne – nieko nedaro
 *   npm run db:seed -- --reset – išvalo visas lenteles ir užpildo iš naujo (tik ne production)
 */
import { PrismaClient, RestaurantType, type Prisma } from "@prisma/client";

import { hashPassword } from "../src/server/users/password";

export const DEMO_PASSWORD = "Demo12345";

const prisma = new PrismaClient();

const restaurants: (Prisma.RestaurantCreateInput & { accountName: string; email: string })[] = [
  {
    name: "Kepykla „Rytas“",
    companyCode: "304512345",
    type: RestaurantType.BAKERY,
    address: "Gedimino pr. 9, Vilnius",
    lat: 54.687157,
    lng: 25.279652,
    phone: "+37060000001",
    vmvtNumber: "VMVT-0001",
    description: "Šviežia duona ir pyragai kasdien.",
    openingHours: "I–V 7:00–20:00, VI 8:00–16:00",
    reminderTime: "17:00",
    payoutAccountId: "acct_fake_rytas",
    accountName: "Kepykla Rytas",
    email: "kepykla@demo.lt",
  },
  {
    name: "Kavinė „Pupa“",
    companyCode: "304512346",
    type: RestaurantType.CAFE,
    address: "Pilies g. 22, Vilnius",
    lat: 54.682934,
    lng: 25.289371,
    phone: "+37060000002",
    vmvtNumber: "VMVT-0002",
    description: "Kava, sumuštiniai ir salotos.",
    openingHours: "Kasdien 8:00–21:00",
    reminderTime: "18:00",
    payoutAccountId: "acct_fake_pupa",
    accountName: "Kavinė Pupa",
    email: "kavine@demo.lt",
  },
  {
    name: "Restoranas „Upė“",
    companyCode: "304512347",
    type: RestaurantType.RESTAURANT,
    address: "Žalgirio g. 90, Vilnius",
    lat: 54.704529,
    lng: 25.272114,
    phone: "+37060000003",
    vmvtNumber: "VMVT-0003",
    description: "Lietuviška virtuvė.",
    openingHours: "Kasdien 11:00–22:00",
    reminderTime: "20:00",
    payoutAccountId: null,
    accountName: "Restoranas Upė",
    email: "restoranas@demo.lt",
  },
];

/** Šiandienos (arba rytojaus) laikas UTC, kai `hour` nurodyta Vilniaus laiku apytiksliai (+2/+3). */
function at(dayOffset: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dayOffset);
  d.setUTCHours(hour - 2, minute, 0, 0);
  return d;
}

async function reset() {
  // Tvarka svarbi dėl išorinių raktų.
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.notificationSettings.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.reservation.deleteMany();
  await prisma.offer.deleteMany();
  await prisma.user.deleteMany();
  await prisma.restaurant.deleteMany();
}

async function main() {
  const wantReset = process.argv.includes("--reset");
  if (wantReset) {
    if (process.env.NODE_ENV === "production") throw new Error("--reset production aplinkoje draudžiamas");
    await reset();
  } else if ((await prisma.user.count()) > 0) {
    console.log("DB jau turi duomenų – demonstraciniai duomenys nekeliami (naudokite --reset).");
    return;
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const now = new Date();

  await prisma.user.create({
    data: {
      name: "Administratorius",
      email: "admin@demo.lt",
      passwordHash,
      role: "ADMIN",
      status: "ACTIVE",
      consentAt: now,
    },
  });

  const created = [];
  for (const { accountName, email, ...data } of restaurants) {
    const r = await prisma.restaurant.create({
      data: {
        ...data,
        status: "APPROVED",
        account: {
          create: { name: accountName, email, passwordHash, role: "RESTAURANT", status: "ACTIVE", consentAt: now },
        },
      },
    });
    created.push(r);
  }

  // Registracija, laukianti administratoriaus sprendimo (el. paštas jau patvirtintas).
  await prisma.restaurant.create({
    data: {
      name: "Parduotuvė „Žalia“",
      companyCode: "304512348",
      type: RestaurantType.SHOP,
      address: "Vilniaus g. 20, Vilnius",
      lat: 54.684512,
      lng: 25.280101,
      phone: "+37060000004",
      vmvtNumber: "VMVT-0004",
      status: "PENDING",
      account: {
        create: {
          name: "Parduotuvė Žalia",
          email: "parduotuve@demo.lt",
          passwordHash,
          role: "RESTAURANT",
          status: "ACTIVE",
          consentAt: now,
        },
      },
    },
  });

  for (const [i, c] of [
    { name: "Jonas Jonaitis", email: "jonas@demo.lt", phone: "+37061111111" },
    { name: "Ona Onaitė", email: "ona@demo.lt", phone: "+37062222222" },
  ].entries()) {
    await prisma.user.create({
      data: {
        ...c,
        passwordHash,
        role: "CLIENT",
        status: "ACTIVE",
        consentAt: now,
        notificationSettings: {
          create: { lat: 54.6872, lng: 25.2797, radiusKm: 3, emailConsent: i === 0 },
        },
      },
    });
  }

  const [bakery, cafe] = created;
  const offers: Prisma.OfferCreateManyInput[] = [
    {
      restaurantId: bakery.id,
      title: "Kepinių rinkinys",
      description: "4–5 dienos kepiniai: bandelės, pyragėliai, duona.",
      allergens: "Glitimas, kiaušiniai, pienas",
      quantity: 10,
      remainingQuantity: 10,
      originalPrice: 8.0,
      discountPrice: 3.5,
      pickupStart: at(0, 18),
      pickupEnd: at(0, 20),
    },
    {
      restaurantId: bakery.id,
      title: "Pyragas",
      description: "Obuolių pyrago gabalėliai.",
      allergens: "Glitimas, kiaušiniai, pienas",
      quantity: 8,
      remainingQuantity: 8,
      originalPrice: 3.0,
      discountPrice: 1.2,
      pickupStart: at(1, 9),
      pickupEnd: at(1, 10),
    },
    {
      restaurantId: cafe.id,
      title: "Sumuštinių rinkinys",
      description: "Du sumuštiniai su vištiena ir daržovėmis.",
      allergens: "Glitimas, garstyčios",
      quantity: 5,
      remainingQuantity: 5,
      originalPrice: 6.0,
      discountPrice: 2.8,
      pickupStart: at(1, 9),
      pickupEnd: at(1, 11),
    },
    {
      restaurantId: cafe.id,
      title: "Salotų dėžutė",
      description: "Šviežios salotos su sūriu.",
      allergens: "Pienas",
      quantity: 6,
      remainingQuantity: 6,
      originalPrice: 7.0,
      discountPrice: 2.9,
      pickupStart: at(1, 19),
      pickupEnd: at(1, 21),
    },
  ];
  await prisma.offer.createMany({ data: offers });

  console.log(`Demonstraciniai duomenys įkelti. Visų paskyrų slaptažodis: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
