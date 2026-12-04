import { expect, type Page } from "@playwright/test";
import { PrismaClient, type UserRole } from "@prisma/client";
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

export async function createRestaurantUser() {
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
    },
  });
  return createUser("RESTAURANT", { restaurantId: restaurant.id });
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/prisijungti");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Slaptažodis").fill(password);
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page).not.toHaveURL(/\/prisijungti/);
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
