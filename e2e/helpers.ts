import { expect, type Page } from "@playwright/test";
import { PrismaClient, type Prisma, type UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

export const prisma = new PrismaClient();
export const PASSWORD = "Slaptas123";

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.lt`;
}

export async function createUser(role: UserRole = "CLIENT", extra: { restaurantId?: number; name?: string } = {}) {
  return prisma.user.create({
    data: {
      name: extra.name ?? "E2E Vartotojas",
      email: uniqueEmail(role.toLowerCase()),
      phone: "+37060000000",
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      role,
      status: "ACTIVE",
      consentAt: new Date(),
      restaurantId: extra.restaurantId,
    },
  });
}

export async function createRestaurantUser(extra: Partial<Prisma.RestaurantUncheckedCreateInput> = {}) {
  const restaurant = await prisma.restaurant.create({
    data: {
      name: "E2E kepykla",
      companyCode: "300000000",
      type: "BAKERY",
      address: "Gedimino pr. 1, Vilnius",
      lat: 54.687,
      lng: 25.279,
      phone: "+37060000001",
      vmvtNumber: "VMVT-E2E",
      status: "APPROVED",
      ...extra,
    },
  });
  return createUser("RESTAURANT", { restaurantId: restaurant.id, name: restaurant.name });
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/prisijungti");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Slaptažodis").fill(password);
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page).not.toHaveURL(/\/prisijungti/);
}

/**
 * Atsijungimas. Prieš tai palaukiama, kol baigsis vykstančios užklausos (pvz. `router.refresh()` po veiksmo):
 * vėluojantis atsakymas su senu slapuku galėtų atnaujinti sesiją po atsijungimo.
 */
export async function logout(page: Page) {
  await page.waitForLoadState("networkidle");
  // Užvesta pelė sustabdo pranešimo (toast) laikmatį; siauram ekrane jis dengia antraštę su mygtuku
  await page.mouse.move(1, (page.viewportSize()?.height ?? 600) - 1);
  await page.getByRole("button", { name: "Atsijungti" }).click();
  await expect(page.getByRole("link", { name: "Prisijungti" })).toBeVisible();
}

/** Nuoroda iš paskutinio netikro laiško gavėjui. */
export async function linkFromLastEmail(to: string): Promise<string> {
  await expect.poll(async () => prisma.testEmail.count({ where: { to } }), { timeout: 10_000 }).toBeGreaterThan(0);
  const mail = await prisma.testEmail.findFirstOrThrow({ where: { to }, orderBy: { id: "desc" } });
  const url = mail.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error("Laiške nėra nuorodos");
  return new URL(url).pathname + new URL(url).search;
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Atskira vieta kiekvienam testui, kad lygiagretūs testai ir demonstraciniai duomenys nesimaišytų paieškoje. */
export function uniqueLocation() {
  // Visas pasaulis: tikimybė, kad du testai (ir ankstesnių paleidimų duomenys) atsidurs 20 km atstumu, nykstamai maža
  return { lat: -60 + Math.random() * 120, lng: -170 + Math.random() * 340 };
}

/** `datetime-local` reikšmė Vilniaus laiku po `days` dienų, nurodytą valandą. */
export function localInput(days: number, time: string) {
  const d = new Date(Date.now() + days * 86_400_000);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vilnius" }).format(d);
  return `${date}T${time}`;
}

/** Restoranas su išmokų sąskaita ir aktyviu pasiūlymu atskiroje vietoje. */
export async function createOfferScene(offer: Partial<Prisma.OfferUncheckedCreateInput> = {}) {
  const loc = uniqueLocation();
  const staff = await createRestaurantUser({
    name: `Kepykla ${Date.now()}`,
    payoutAccountId: "acct_fake_e2e",
    lat: loc.lat,
    lng: loc.lng,
  });
  const created = await prisma.offer.create({
    data: {
      restaurantId: staff.restaurantId!,
      title: `Rinkinys ${Math.random().toString(36).slice(2, 7)}`,
      description: "Šviežia",
      allergens: "GLUTEN",
      quantity: 5,
      remainingQuantity: 5,
      originalPrice: 8,
      discountPrice: 3.5,
      pickupStart: new Date(Date.now() + 3 * 3600_000),
      pickupEnd: new Date(Date.now() + 5 * 3600_000),
      ...offer,
    },
  });
  return { staff, offer: created };
}
