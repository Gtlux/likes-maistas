import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { PHOTO_OUTPUT_MAX_BYTES } from "@/lib/validation/offers";
import { DomainError } from "@/server/errors";
import { processPhoto, uploadOfferPhoto } from "@/server/offers/photos";
import {
  cancelImpacts,
  cancelOffer,
  closeExpiredOffers,
  createOffer,
  getPublicOffer,
  listOwnOffers,
  searchOffers,
  updateOffer,
} from "@/server/offers/service";
import { setImageStorage } from "@/server/offers/storage";
import { LocalImageStorage } from "@/server/offers/storage/local";
import { setGeocoder } from "@/server/restaurants/geocoder";
import { resetDatabase } from "../helpers/db";
import { createOffer as makeOffer, createRestaurant, createUser } from "../helpers/factories";

const NOW = new Date("2026-11-22T10:00:00Z"); // 12:00 Vilniuje
const CENTER = { lat: 54.687157, lng: 25.279652 };

let uploadDir: string;
beforeAll(async () => {
  uploadDir = await mkdtemp(path.join(tmpdir(), "nuotraukos-"));
  setImageStorage(new LocalImageStorage(uploadDir));
});
afterAll(async () => {
  setImageStorage(undefined);
  await rm(uploadDir, { recursive: true, force: true });
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDatabase();
  setGeocoder(undefined);
});

async function restaurantUser(overrides: Parameters<typeof createRestaurant>[0] = {}) {
  const restaurant = await createRestaurant({ payoutAccountId: "acct_test", ...overrides });
  const user = await createUser({ role: "RESTAURANT", restaurantId: restaurant.id });
  return { restaurant, user };
}

const valid = {
  title: "Kepinių rinkinys",
  description: "Šios dienos kepiniai",
  allergens: ["GLUTEN", "MILK"],
  quantity: "10",
  originalPrice: "8,00",
  discountPrice: "3,50",
  pickupStart: "2026-11-22T18:00",
  pickupEnd: "2026-11-22T20:00",
  photoUrl: "",
};

async function fieldErrors(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof DomainError) return { code: e.code, fields: e.fieldErrors ?? {} };
    throw e;
  }
  throw new Error("Tikėtasi klaidos");
}

async function reserve(offerId: number, quantity: number, status: "PAID" | "PENDING_PAYMENT" | "CANCELLED" = "PAID") {
  const client = await createUser();
  await prisma.reservation.create({
    data: { clientId: client.id, offerId, quantity, amount: 3.5 * quantity, status, expiresAt: NOW },
  });
  if (status !== "CANCELLED") {
    await prisma.offer.update({ where: { id: offerId }, data: { remainingQuantity: { decrement: quantity } } });
  }
}

describe("TS13: pasiūlymo paskelbimas (R15)", () => {
  it("sukuria ACTIVE pasiūlymą: likutis = kiekis, laikas UTC, alergenai kodais", async () => {
    const { user, restaurant } = await restaurantUser();
    const offer = await createOffer(user, valid, NOW);
    expect(offer).toMatchObject({
      restaurantId: restaurant.id,
      status: "ACTIVE",
      quantity: 10,
      remainingQuantity: 10,
      allergens: "GLUTEN,MILK",
      photoUrl: null,
    });
    expect(Number(offer.originalPrice)).toBe(8);
    expect(Number(offer.discountPrice)).toBe(3.5);
    expect(offer.pickupStart.toISOString()).toBe("2026-11-22T16:00:00.000Z");
    expect(await prisma.auditLog.count({ where: { action: "pasiūlymas_paskelbtas" } })).toBe(1);
  });

  it.each([
    [{ quantity: "0" }, "quantity", "validation.quantity"],
    [{ quantity: "1000" }, "quantity", "validation.quantity"],
    [{ quantity: "2.5" }, "quantity", "validation.quantity"],
    [{ discountPrice: "8,00" }, "discountPrice", "validation.discountPrice"],
    [{ discountPrice: "9" }, "discountPrice", "validation.discountPrice"],
    [{ originalPrice: "abc" }, "originalPrice", "validation.price"],
    [{ originalPrice: "0" }, "originalPrice", "validation.price"],
    [{ pickupEnd: "2026-11-22T17:00" }, "pickupEnd", "validation.pickupEnd"],
    [{ pickupStart: "2026-11-21T08:00", pickupEnd: "2026-11-22T11:30" }, "pickupEnd", "validation.pickupEndPast"],
    [{ allergens: [] }, "allergens", "validation.allergens"],
    [{ allergens: ["NONE", "MILK"] }, "allergens", "validation.allergensNone"],
    [{ title: "" }, "title", "validation.required"],
  ])("validacija %o", async (patch, field, code) => {
    const { user } = await restaurantUser();
    const r = await fieldErrors(createOffer(user, { ...valid, ...patch }, NOW));
    expect(r.fields[field]).toBe(code);
    expect(await prisma.offer.count()).toBe(0);
  });

  it("ribinės reikšmės: kiekis 1 ir 999 tinka", async () => {
    const { user } = await restaurantUser();
    await createOffer(user, { ...valid, quantity: "1" }, NOW);
    await createOffer(user, { ...valid, quantity: "999" }, NOW);
    expect(await prisma.offer.count()).toBe(2);
  });

  it("skelbti negali restoranas be išmokų sąskaitos ar nepatvirtintas", async () => {
    const a = await restaurantUser({ payoutAccountId: null });
    expect((await fieldErrors(createOffer(a.user, valid, NOW))).code).toBe("offers.cannotPublish");
    const b = await restaurantUser({ status: "PENDING" });
    expect((await fieldErrors(createOffer(b.user, valid, NOW))).code).toBe("offers.cannotPublish");
    const client = await createUser();
    expect((await fieldErrors(createOffer(client, valid, NOW))).code).toBe("errors.forbidden");
  });

  it("nuotrauka sumažinama iki ≤ 1 MB, saugoma restorano kataloge", async () => {
    const { user, restaurant } = await restaurantUser();
    // Triukšminga 4000×3000 PNG (> 5 MB būtų per didelė įkėlimui, todėl tikriname apdorojimą tiesiogiai)
    const noise = Buffer.alloc(2000 * 1500 * 3);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
    const big = await sharp(noise, { raw: { width: 2000, height: 1500, channels: 3 } })
      .jpeg({ quality: 100 })
      .toBuffer();
    expect(big.length).toBeGreaterThan(PHOTO_OUTPUT_MAX_BYTES);
    const out = await processPhoto(big);
    expect(out.length).toBeLessThanOrEqual(PHOTO_OUTPUT_MAX_BYTES);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(1600);

    const file = new File([new Uint8Array(big)], "foto.jpg", { type: "image/jpeg" });
    const url = await uploadOfferPhoto(restaurant.id, file);
    expect(url).toMatch(new RegExp(`^/api/nuotraukos/restoranai/${restaurant.id}/.+\\.webp$`));
    const offer = await createOffer(user, { ...valid, photoUrl: url }, NOW);
    expect(offer.photoUrl).toBe(url);
  });

  it("netinkama nuotrauka atmetama; svetimas URL neleidžiamas", async () => {
    const { user, restaurant } = await restaurantUser();
    const other = await restaurantUser();
    const text = new File(["ne nuotrauka"], "a.txt", { type: "text/plain" });
    expect((await fieldErrors(uploadOfferPhoto(restaurant.id, text))).code).toBe("offers.photoType");
    const fake = new File(["ne nuotrauka"], "a.png", { type: "image/png" });
    expect((await fieldErrors(uploadOfferPhoto(restaurant.id, fake))).code).toBe("offers.photoInvalid");
    const huge = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "a.png", { type: "image/png" });
    expect((await fieldErrors(uploadOfferPhoto(restaurant.id, huge))).code).toBe("offers.photoTooLarge");

    const foreign = await fieldErrors(createOffer(user, { ...valid, photoUrl: "https://blogas.lt/x.webp" }, NOW));
    expect(foreign.fields.photoUrl).toBe("offers.photoInvalid");
    const othersPhoto = `/api/nuotraukos/restoranai/${other.restaurant.id}/x.webp`;
    expect((await fieldErrors(createOffer(user, { ...valid, photoUrl: othersPhoto }, NOW))).fields.photoUrl).toBe(
      "offers.photoInvalid",
    );
    const traversal = `/api/nuotraukos/restoranai/${restaurant.id}/../../x.webp`;
    expect((await fieldErrors(createOffer(user, { ...valid, photoUrl: traversal }, NOW))).fields.photoUrl).toBe(
      "offers.photoInvalid",
    );
  });
});

describe("TS14: redagavimas (R16)", () => {
  it("be rezervacijų keičiama viskas", async () => {
    const { user } = await restaurantUser();
    const offer = await createOffer(user, valid, NOW);
    const updated = await updateOffer(
      user,
      offer.id,
      { ...valid, title: "Naujas", originalPrice: "9", discountPrice: "4", pickupEnd: "2026-11-22T21:00" },
      NOW,
    );
    expect(updated.title).toBe("Naujas");
    expect(Number(updated.discountPrice)).toBe(4);
    expect(updated.pickupEnd.toISOString()).toBe("2026-11-22T19:00:00.000Z");
  });

  it("esant rezervacijų kainų ir laiko keisti negalima, kiekis ≥ rezervuotas", async () => {
    const { user } = await restaurantUser();
    const offer = await createOffer(user, valid, NOW);
    await reserve(offer.id, 3, "PAID");
    await reserve(offer.id, 2, "PENDING_PAYMENT");
    await reserve(offer.id, 4, "CANCELLED"); // neužima kiekio

    const prices = await fieldErrors(updateOffer(user, offer.id, { ...valid, discountPrice: "3,00" }, NOW));
    expect(prices.fields).toEqual({ discountPrice: "offers.lockedReserved" });
    const times = await fieldErrors(updateOffer(user, offer.id, { ...valid, pickupStart: "2026-11-22T17:00" }, NOW));
    expect(times.fields).toEqual({ pickupStart: "offers.lockedReserved" });
    const qty = await fieldErrors(updateOffer(user, offer.id, { ...valid, quantity: "4" }, NOW));
    expect(qty.fields).toEqual({ quantity: "offers.quantityBelowReserved" });

    const same = await updateOffer(user, offer.id, { ...valid, title: "Kitas", quantity: "7" }, NOW);
    expect(same).toMatchObject({ title: "Kitas", quantity: 7, remainingQuantity: 2, status: "ACTIVE" });
  });

  it("kiekis = rezervuotam → SOLD_OUT; padidinus → vėl ACTIVE", async () => {
    const { user } = await restaurantUser();
    const offer = await createOffer(user, { ...valid, quantity: "5" }, NOW);
    await reserve(offer.id, 5);
    await prisma.offer.update({ where: { id: offer.id }, data: { status: "SOLD_OUT" } });
    const more = await updateOffer(user, offer.id, { ...valid, quantity: "8" }, NOW);
    expect(more).toMatchObject({ remainingQuantity: 3, status: "ACTIVE" });
    const exact = await updateOffer(user, offer.id, { ...valid, quantity: "5" }, NOW);
    expect(exact).toMatchObject({ remainingQuantity: 0, status: "SOLD_OUT" });
  });

  it("svetimo, atšaukto ar pasibaigusio pasiūlymo redaguoti negalima", async () => {
    const { user } = await restaurantUser();
    const other = await restaurantUser();
    const offer = await createOffer(user, valid, NOW);
    expect((await fieldErrors(updateOffer(other.user, offer.id, valid, NOW))).code).toBe("offers.notFound");
    const later = new Date("2026-11-22T19:00:00Z");
    expect((await fieldErrors(updateOffer(user, offer.id, valid, later))).code).toBe("offers.notEditable");
    await cancelOffer(user, offer.id, { reason: "Baigėsi" }, NOW);
    expect((await fieldErrors(updateOffer(user, offer.id, valid, NOW))).code).toBe("offers.notEditable");
  });
});

describe("R17–R18: atšaukimas ir būsenos", () => {
  it("atšaukiama su priežastimi; pasekmės suskaičiuojamos", async () => {
    const { user } = await restaurantUser();
    const offer = await createOffer(user, valid, NOW);
    await reserve(offer.id, 1, "PAID");
    await reserve(offer.id, 1, "PAID");
    await reserve(offer.id, 1, "PENDING_PAYMENT");
    expect((await cancelImpacts([offer.id])).get(offer.id)).toEqual({ paid: 2, pendingPayment: 1 });

    expect((await fieldErrors(cancelOffer(user, offer.id, { reason: "" }, NOW))).fields.reason).toBeDefined();
    const other = await restaurantUser();
    expect((await fieldErrors(cancelOffer(other.user, offer.id, { reason: "Baigėsi" }, NOW))).code).toBe(
      "offers.notFound",
    );
    const cancelled = await cancelOffer(user, offer.id, { reason: "Baigėsi produktai" }, NOW);
    expect(cancelled).toMatchObject({ status: "CANCELLED", reason: "Baigėsi produktai" });
    expect((await fieldErrors(cancelOffer(user, offer.id, { reason: "Dar kartą" }, NOW))).code).toBe(
      "offers.notCancellable",
    );
  });

  it("pasibaigus atsiėmimo laikui pasiūlymas uždaromas", async () => {
    const restaurant = await createRestaurant();
    const old = await makeOffer(restaurant.id, { pickupEnd: new Date(NOW.getTime() - 1000) });
    const sold = await makeOffer(restaurant.id, { status: "SOLD_OUT", pickupEnd: new Date(NOW.getTime() - 1000) });
    const cancelled = await makeOffer(restaurant.id, { status: "CANCELLED", pickupEnd: new Date(NOW.getTime() - 1) });
    const future = await makeOffer(restaurant.id, { pickupEnd: new Date(NOW.getTime() + 1000) });
    expect(await closeExpiredOffers(NOW)).toBe(2);
    const status = async (id: number) => (await prisma.offer.findUniqueOrThrow({ where: { id } })).status;
    expect(await status(old.id)).toBe("CLOSED");
    expect(await status(sold.id)).toBe("CLOSED");
    expect(await status(cancelled.id)).toBe("CANCELLED");
    expect(await status(future.id)).toBe("ACTIVE");
  });

  it("darbuotojas mato tik savo pasiūlymus, filtruoja pagal būseną", async () => {
    const { user, restaurant } = await restaurantUser();
    const other = await restaurantUser();
    await makeOffer(restaurant.id);
    await makeOffer(restaurant.id, { status: "CANCELLED" });
    await makeOffer(other.restaurant.id);
    expect(await listOwnOffers(user)).toHaveLength(2);
    expect(await listOwnOffers(user, "CANCELLED")).toHaveLength(1);
  });
});

describe("TS15: paieška (R19)", () => {
  // ~1 km į šiaurę ≈ 0,009°
  const north = (km: number) => ({ lat: CENTER.lat + km * 0.008983, lng: CENTER.lng });
  const at = (h: number) => new Date(NOW.getTime() + h * 3600_000);

  async function scene() {
    const near = await createRestaurant({ name: "Arti", ...north(0.5) });
    const mid = await createRestaurant({ name: "Vidutiniškai", ...north(2) });
    const far = await createRestaurant({ name: "Toli", ...north(8) });
    const pending = await createRestaurant({ name: "Laukia", status: "PENDING", ...north(0.2) });
    const inactive = await createRestaurant({ name: "Neaktyvus", status: "INACTIVE", ...north(0.2) });
    const offers = {
      near: await makeOffer(near.id, { title: "Arti", discountPrice: 2, pickupStart: at(6), pickupEnd: at(8) }),
      mid: await makeOffer(mid.id, { title: "Vidutinis", discountPrice: 4, pickupStart: at(22), pickupEnd: at(24) }),
      far: await makeOffer(far.id, { title: "Tolimas", discountPrice: 1, pickupStart: at(6), pickupEnd: at(8) }),
    };
    // Neturi būti rodomi:
    await makeOffer(near.id, { title: "Išparduotas", status: "SOLD_OUT", remainingQuantity: 0 });
    await makeOffer(near.id, { title: "Atšauktas", status: "CANCELLED" });
    await makeOffer(near.id, { title: "Be likučio", remainingQuantity: 0 });
    await makeOffer(near.id, { title: "Pasibaigęs", pickupStart: at(-3), pickupEnd: at(-1) });
    await makeOffer(pending.id, { title: "Nepatvirtinto" });
    await makeOffer(inactive.id, { title: "Neaktyvaus" });
    return offers;
  }

  const params = (p: Partial<Parameters<typeof searchOffers>[0]> = {}) => ({
    lat: CENTER.lat,
    lng: CENTER.lng,
    radius: 3,
    pickup: "any" as const,
    ...p,
  });

  it("tik ACTIVE su likučiu ir patvirtintų restoranų, spindulyje, pagal atstumą", async () => {
    await scene();
    const r = await searchOffers(params(), NOW);
    expect(r.source).toBe("coords");
    expect(r.items.map((i) => i.title)).toEqual(["Arti", "Vidutinis"]);
    expect(r.items[0].distanceKm).toBeCloseTo(0.5, 1);
    expect(r.items[1].distanceKm).toBeCloseTo(2, 1);
    expect(r.items[0].restaurantName).toBe("Arti");

    const wide = await searchOffers(params({ radius: 10 }), NOW);
    expect(wide.items.map((i) => i.title)).toEqual(["Arti", "Vidutinis", "Tolimas"]);
    const narrow = await searchOffers(params({ radius: 1 }), NOW);
    expect(narrow.items.map((i) => i.title)).toEqual(["Arti"]);
  });

  it("kainos ir atsiėmimo laiko filtrai", async () => {
    await scene();
    const cheap = await searchOffers(params({ radius: 10, maxPrice: 2 }), NOW);
    expect(cheap.items.map((i) => i.title)).toEqual(["Arti", "Tolimas"]);
    // NOW = 12:00 Vilniuje; „Arti“ šiandien 18:00, „Vidutinis“ rytoj 10:00
    const today = await searchOffers(params({ pickup: "today" }), NOW);
    expect(today.items.map((i) => i.title)).toEqual(["Arti"]);
    const tomorrow = await searchOffers(params({ pickup: "tomorrow" }), NOW);
    expect(tomorrow.items.map((i) => i.title)).toEqual(["Vidutinis"]);
  });

  it("pasibaigę pasiūlymai uždaromi paieškos metu", async () => {
    const offers = await scene();
    await searchOffers(params(), NOW);
    expect((await prisma.offer.findFirstOrThrow({ where: { title: "Pasibaigęs" } })).status).toBe("CLOSED");
    expect((await prisma.offer.findUniqueOrThrow({ where: { id: offers.near.id } })).status).toBe("ACTIVE");
  });

  it("vieta iš adreso; nerastas adresas – numatytoji vieta", async () => {
    setGeocoder({ geocode: async (a) => (a.includes("nerastas") ? null : north(2)) });
    await scene();
    const byAddress = await searchOffers({ address: "Kalvarijų g. 1", radius: 1, pickup: "any" }, NOW);
    expect(byAddress.source).toBe("address");
    expect(byAddress.items.map((i) => i.title)).toEqual(["Vidutinis"]);
    const missing = await searchOffers({ address: "nerastas", radius: 1, pickup: "any" }, NOW);
    expect(missing).toMatchObject({ source: "default", addressNotFound: true, center: CENTER });
    const none = await searchOffers({ radius: 1, pickup: "any" }, NOW);
    expect(none).toMatchObject({ source: "default", addressNotFound: false });
  });

  it("viešas pasiūlymo langas nerodo nepatvirtintų restoranų ir pašalintų pasiūlymų", async () => {
    const ok = await createRestaurant();
    const pending = await createRestaurant({ status: "PENDING" });
    const a = await makeOffer(ok.id);
    const removed = await makeOffer(ok.id, { status: "REMOVED" });
    const hidden = await makeOffer(pending.id);
    expect(await getPublicOffer(a.id)).not.toBeNull();
    expect(await getPublicOffer(removed.id)).toBeNull();
    expect(await getPublicOffer(hidden.id)).toBeNull();
  });
});
