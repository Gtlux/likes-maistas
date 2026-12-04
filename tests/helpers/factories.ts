import type { Prisma, UserRole, UserStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { hashPassword } from "@/server/users/password";

export const PASSWORD = "Slaptas123";
let seq = 0;

export async function createUser(
  overrides: Partial<Prisma.UserUncheckedCreateInput> & { role?: UserRole; status?: UserStatus } = {},
) {
  seq += 1;
  return prisma.user.create({
    data: {
      name: `Vartotojas ${seq}`,
      email: `vartotojas${seq}@test.lt`,
      phone: "+37060000000",
      passwordHash: await hashPassword(PASSWORD),
      role: "CLIENT",
      status: "ACTIVE",
      consentAt: new Date(),
      ...overrides,
    },
  });
}

export async function createRestaurant(overrides: Partial<Prisma.RestaurantUncheckedCreateInput> = {}) {
  seq += 1;
  return prisma.restaurant.create({
    data: {
      name: `Restoranas ${seq}`,
      companyCode: `30000${seq}`,
      type: "RESTAURANT",
      address: "Gedimino pr. 1, Vilnius",
      lat: 54.687,
      lng: 25.279,
      phone: "+37060000001",
      vmvtNumber: `VMVT-${seq}`,
      status: "APPROVED",
      ...overrides,
    },
  });
}

export async function createOffer(restaurantId: number, overrides: Partial<Prisma.OfferUncheckedCreateInput> = {}) {
  const now = Date.now();
  return prisma.offer.create({
    data: {
      restaurantId,
      title: "Pyragas",
      description: "Aprašymas",
      allergens: "Glitimas",
      quantity: 5,
      remainingQuantity: 5,
      originalPrice: 6,
      discountPrice: 3,
      pickupStart: new Date(now + 3600_000),
      pickupEnd: new Date(now + 7200_000),
      ...overrides,
    },
  });
}

/** Paskutinis netikros el. pašto paslaugos laiškas gavėjui. */
export async function lastEmailTo(to: string) {
  return prisma.testEmail.findFirst({ where: { to }, orderBy: { id: "desc" } });
}

/** Žetonas iš laiško nuorodos (…?token=XXX). */
export function tokenFromEmail(text: string): string {
  const m = text.match(/token=([^\s&]+)/);
  if (!m) throw new Error("Laiške nėra nuorodos su žetonu");
  return decodeURIComponent(m[1]);
}
