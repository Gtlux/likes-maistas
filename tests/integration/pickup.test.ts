import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { DomainError } from "@/server/errors";
import { getPaymentProvider, setPaymentProvider } from "@/server/payments/provider";
import { FakePaymentProvider, fakeWebhook } from "@/server/payments/provider/fake";
import { handlePaymentEvent, processPendingPayouts } from "@/server/payments/service";
import { checkPickupCode, confirmPickup, dailySummary, listTodayReservations } from "@/server/reservations/restaurant";
import {
  cancelReservationByClient,
  listClientReservations,
  markNoShows,
  reserve,
  RESERVATION_BAN_MS,
} from "@/server/reservations/service";
import { resetDatabase } from "../helpers/db";
import { createOffer, createRestaurant, createUser, lastEmailTo } from "../helpers/factories";

const NOW = new Date();
const later = (ms: number) => new Date(NOW.getTime() + ms);
const HOUR = 3600_000;
const DAY = 86_400_000;

class TrackingProvider extends FakePaymentProvider {
  transfers: { amount: number; destination: string; idempotencyKey: string }[] = [];
  failTransfers = false;
  async transfer(input: {
    amount: number;
    currency: string;
    destination: string;
    paymentIntentId: string;
    idempotencyKey: string;
  }) {
    if (this.failTransfers) throw new Error("Stripe nepasiekiamas");
    this.transfers.push({ amount: input.amount, destination: input.destination, idempotencyKey: input.idempotencyKey });
    return super.transfer(input);
  }
}
let provider: TrackingProvider;

beforeEach(async () => {
  await resetDatabase();
  provider = new TrackingProvider();
  setPaymentProvider(provider);
});
afterAll(async () => {
  setPaymentProvider(undefined);
  await prisma.$disconnect();
});

async function restaurantScene() {
  const restaurant = await createRestaurant({ payoutAccountId: "acct_test" });
  const staff = await createUser({ role: "RESTAURANT", restaurantId: restaurant.id });
  return { restaurant, staff };
}

async function offerFor(restaurantId: number, data: Parameters<typeof createOffer>[1] = {}) {
  return createOffer(restaurantId, {
    quantity: 10,
    remainingQuantity: 10,
    discountPrice: 3.5,
    pickupStart: later(HOUR),
    pickupEnd: later(2 * HOUR),
    ...data,
  });
}

/** Apmokėta rezervacija (R20 + R22). */
async function paidReservation(client: { id: number } & Parameters<typeof reserve>[0], offerId: number, quantity = 1) {
  const { reservationId } = await reserve(client, { offerId, quantity }, NOW);
  const r = await prisma.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { payment: true } });
  const { payload, signature } = fakeWebhook("payment_intent.succeeded", r.payment!.providerOperationId);
  await handlePaymentEvent(getPaymentProvider().parseWebhook(payload, signature), NOW);
  return prisma.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { payment: true } });
}

async function error(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  throw new Error("Tikėtasi klaidos");
}

describe("TS28: atsiėmimo kodo patikrinimas (R25)", () => {
  it("teisingas kodas → duomenys, patvirtinus COMPLETED ir išmoka su komisiniu", async () => {
    const { restaurant, staff } = await restaurantScene();
    const offer = await offerFor(restaurant.id);
    const client = await createUser({ name: "Jonas Petraitis", phone: "+37061234567" });
    const r = await paidReservation(client, offer.id, 2);

    // Kodas įvedamas mažosiomis su tarpais – normalizuojamas
    const code = r.pickupCode!.toLowerCase().replace(/^(...)/, "$1 ");
    const details = await checkPickupCode(staff, { code }, NOW);
    expect(details).toMatchObject({
      id: r.id,
      clientName: "Jonas Petraitis",
      clientPhone: "+37061234567",
      offerTitle: offer.title,
      quantity: 2,
      amount: 7,
    });

    await confirmPickup(staff, r.id, later(HOUR + 60_000));
    const done = await prisma.reservation.findUniqueOrThrow({ where: { id: r.id }, include: { payment: true } });
    expect(done.status).toBe("COMPLETED");
    expect(done.pickedUpAt).not.toBeNull();
    expect(done.payment).toMatchObject({ payoutStatus: "PAID" });
    expect(Number(done.payment!.commission)).toBe(0.7);
    expect(Number(done.payment!.restaurantAmount)).toBe(6.3);
    expect(done.payment!.paidOutAt).not.toBeNull();
    expect(provider.transfers).toEqual([
      { amount: 6.3, destination: "acct_test", idempotencyKey: `ismoka-${done.payment!.id}` },
    ]);

    // Antras kartas – kodas jau panaudotas, antros išmokos nėra
    expect(await error(checkPickupCode(staff, { code: r.pickupCode }, NOW))).toBe("pickupCheck.used");
    expect(await error(confirmPickup(staff, r.id, NOW))).toBe("pickupCheck.used");
    expect(await processPendingPayouts(NOW)).toBe(0);
    expect(provider.transfers).toHaveLength(1);
  });

  it("svetimo restorano, neteisingas, atšauktas ir pasibaigęs kodas → klaida", async () => {
    const { restaurant, staff } = await restaurantScene();
    const other = await restaurantScene();
    const offer = await offerFor(restaurant.id);
    const client = await createUser();
    const r = await paidReservation(client, offer.id);

    expect(await error(checkPickupCode(other.staff, { code: r.pickupCode }, NOW))).toBe("pickupCheck.invalid");
    expect(await error(confirmPickup(other.staff, r.id, NOW))).toBe("pickupCheck.invalid");
    expect(await error(checkPickupCode(staff, { code: "ZZZZZZ" }, NOW))).toBe("pickupCheck.invalid");
    expect(await error(checkPickupCode(staff, { code: "AB1" }, NOW))).toBe("errors.validation");
    const client2 = await createUser();
    expect(await error(checkPickupCode(client2, { code: r.pickupCode }, NOW))).toBe("errors.forbidden");

    // Pasibaigęs atsiėmimo laikas
    expect(await error(confirmPickup(staff, r.id, later(3 * HOUR)))).toBe("pickupCheck.expired");
    expect(await error(checkPickupCode(staff, { code: r.pickupCode }, later(3 * HOUR)))).toBe("pickupCheck.expired");
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("NO_SHOW");

    // Atšaukta rezervacija
    const r2 = await paidReservation(client, offer.id);
    await cancelReservationByClient(client, r2.id, NOW);
    expect(await error(checkPickupCode(staff, { code: r2.pickupCode }, NOW))).toBe("pickupCheck.cancelled");
  });

  it("išmokai nepavykus – NOT_PAID, pakartojama vėliau", async () => {
    const { restaurant, staff } = await restaurantScene();
    const offer = await offerFor(restaurant.id);
    const r = await paidReservation(await createUser(), offer.id);
    provider.failTransfers = true;
    await confirmPickup(staff, r.id, NOW);
    let p = await prisma.payment.findUniqueOrThrow({ where: { reservationId: r.id } });
    expect(p.payoutStatus).toBe("NOT_PAID");
    expect(await prisma.auditLog.count({ where: { entityId: `išmoka_${p.id}` } })).toBe(1);

    provider.failTransfers = false;
    expect(await processPendingPayouts(NOW)).toBe(1);
    p = await prisma.payment.findUniqueOrThrow({ where: { reservationId: r.id } });
    expect(p.payoutStatus).toBe("PAID");
  });

  it("šiandienos sąraše – tik šios dienos apmokėtos ir vėlesnės būsenos", async () => {
    const { restaurant, staff } = await restaurantScene();
    const today = await offerFor(restaurant.id);
    const tomorrow = await offerFor(restaurant.id, {
      pickupStart: later(DAY + HOUR),
      pickupEnd: later(DAY + 2 * HOUR),
    });
    const client = await createUser();
    const r1 = await paidReservation(client, today.id);
    await paidReservation(client, tomorrow.id);
    await reserve(client, { offerId: today.id, quantity: 1 }, NOW); // neapmokėta – nerodoma
    const list = await listTodayReservations(staff, NOW);
    // Jei testas vykdomas prieš pat vidurnaktį, „šiandienos“ pasiūlymas gali būti jau rytoj
    if (formatDate(today.pickupStart) === formatDate(NOW)) expect(list.map((r) => r.id)).toEqual([r1.id]);
    else expect(list.map((r) => r.id)).not.toContain(r1.id);
  });
});

describe("TS29: neatsiėmimas ir draudimas (R26)", () => {
  it("pasibaigus laikui PAID → NO_SHOW, pinigai negrąžinami, išmoka restoranui", async () => {
    const { restaurant } = await restaurantScene();
    const offer = await offerFor(restaurant.id);
    const client = await createUser();
    const r = await paidReservation(client, offer.id);
    expect(await markNoShows(later(HOUR + 30 * 60_000))).toBe(0);
    expect(await markNoShows(later(2 * HOUR))).toBe(1);
    const done = await prisma.reservation.findUniqueOrThrow({ where: { id: r.id }, include: { payment: true } });
    expect(done.status).toBe("NO_SHOW");
    expect(done.payment).toMatchObject({ status: "SUCCEEDED", payoutStatus: "PAID" });
    expect(provider.transfers).toHaveLength(1);
    expect(await markNoShows(later(3 * HOUR))).toBe(0);
  });

  it("3 neatsiėmimai per 30 d. → draudimas 7 d. su pranešimu; kitos funkcijos veikia", async () => {
    const { restaurant } = await restaurantScene();
    const client = await createUser();
    const offers = [];
    for (let i = 0; i < 4; i++) offers.push(await offerFor(restaurant.id));
    await paidReservation(client, offers[0].id);
    await paidReservation(client, offers[1].id);
    const end = later(2 * HOUR);
    await markNoShows(end);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: client.id } })).reservationBannedUntil).toBeNull();

    await paidReservation(client, offers[2].id);
    await markNoShows(end);
    const banned = await prisma.user.findUniqueOrThrow({ where: { id: client.id } });
    expect(banned.reservationBannedUntil?.getTime()).toBe(end.getTime() + RESERVATION_BAN_MS);
    const n = await prisma.notification.findFirstOrThrow({
      where: { recipientId: client.id, type: "RESERVATION_BAN" },
    });
    expect(n).toMatchObject({ emailRequired: true, emailSent: true });
    expect((await lastEmailTo(client.email))?.text).toContain("rezervuoti negalėsite");

    // Draudimo metu rezervuoti negalima, bet rezervacijų sąrašas veikia
    const fresh = await offerFor(restaurant.id, { pickupStart: later(9 * DAY), pickupEnd: later(10 * DAY) });
    const reserveAt = (at: Date) => reserve(banned, { offerId: fresh.id, quantity: 1 }, at);
    expect(await error(reserveAt(later(3 * HOUR)))).toBe("reservations.banned");
    expect(await listClientReservations(banned, "istorija", later(3 * HOUR))).toHaveLength(3);
    // Pasibaigus draudimui – vėl galima
    await reserveAt(new Date(end.getTime() + RESERVATION_BAN_MS + 1000));
  });

  it("neatsiėmimai senesni nei 30 d. ir jau nubausti nesukelia naujo draudimo", async () => {
    const { restaurant } = await restaurantScene();
    const client = await createUser();
    // Du seni neatsiėmimai (prieš 40 d.)
    for (let i = 0; i < 2; i++) {
      const old = await offerFor(restaurant.id, { pickupStart: later(-40 * DAY - HOUR), pickupEnd: later(-40 * DAY) });
      await prisma.reservation.create({
        data: {
          clientId: client.id,
          offerId: old.id,
          quantity: 1,
          amount: 3.5,
          status: "NO_SHOW",
          expiresAt: later(-41 * DAY),
        },
      });
    }
    await paidReservation(client, (await offerFor(restaurant.id)).id);
    await markNoShows(later(2 * HOUR));
    expect((await prisma.user.findUniqueOrThrow({ where: { id: client.id } })).reservationBannedUntil).toBeNull();

    // Ankstesnis draudimas ką tik baigėsi: neatsiėmimai iki jo pradžios (prieš 7 d.) nebeskaičiuojami
    const lastBan = later(-1);
    await prisma.user.update({ where: { id: client.id }, data: { reservationBannedUntil: lastBan } });
    for (let i = 0; i < 2; i++) {
      const o = await offerFor(restaurant.id, { pickupStart: later(-10 * DAY - HOUR), pickupEnd: later(-10 * DAY) });
      await prisma.reservation.create({
        data: {
          clientId: client.id,
          offerId: o.id,
          quantity: 1,
          amount: 3.5,
          status: "NO_SHOW",
          expiresAt: o.pickupStart,
        },
      });
    }
    await paidReservation(client, (await offerFor(restaurant.id)).id);
    await markNoShows(later(2 * HOUR));
    expect((await prisma.user.findUniqueOrThrow({ where: { id: client.id } })).reservationBannedUntil).toEqual(lastBan);
  });
});

describe("TS40: dienos suvestinė (R38)", () => {
  it("kiekiai ir pajamos teisingi, matomas tik savas restoranas", async () => {
    const { restaurant, staff } = await restaurantScene();
    const a = await offerFor(restaurant.id, {
      title: "Bandelės",
      quantity: 12,
      remainingQuantity: 12,
      discountPrice: 0.9,
    });
    const b = await offerFor(restaurant.id, {
      title: "Dienos sriuba",
      quantity: 12,
      remainingQuantity: 12,
      discountPrice: 5.9,
    });
    const other = await restaurantScene();
    const foreign = await offerFor(other.restaurant.id);
    const client = await createUser();

    const completed = await paidReservation(client, a.id, 2); // atsiimta
    await paidReservation(client, a.id, 1); // neatsiimta
    const cancelled = await paidReservation(client, b.id, 1); // atšaukta
    await paidReservation(client, b.id, 3); // dar apmokėta (ne pajamos)
    await reserve(client, { offerId: b.id, quantity: 1 }, NOW); // neapmokėta – neskaičiuojama
    await paidReservation(client, foreign.id, 4); // kito restorano
    await confirmPickup(staff, completed.id, NOW);
    await cancelReservationByClient(client, cancelled.id, NOW);

    // „a“ neatsiimta paaiškėja po atsiėmimo pabaigos; „b“ pabaiga vėlesnė – jos rezervacija lieka PAID
    await prisma.offer.update({ where: { id: b.id }, data: { pickupEnd: later(5 * HOUR) } });
    const at = later(3 * HOUR);
    const s = (await dailySummary(staff, formatDate(a.pickupStart), at))!;
    expect(s.totals).toEqual({ sold: 6, pickedUp: 2, noShow: 1, cancelled: 1, revenue: 2.7 });
    expect(s.offers).toEqual([
      { id: a.id, title: "Bandelės", quantity: 12, sold: 3, pickedUp: 2, noShow: 1, revenue: 2.7 },
      { id: b.id, title: "Dienos sriuba", quantity: 12, sold: 3, pickedUp: 0, noShow: 0, revenue: 0 },
    ]);
    expect(s.reservations.map((r) => r.status)).toEqual(["COMPLETED", "NO_SHOW", "CANCELLED", "PAID"]);

    const otherDay = await dailySummary(staff, formatDate(later(-10 * DAY)), at);
    expect(otherDay).toEqual({
      totals: { sold: 0, pickedUp: 0, noShow: 0, cancelled: 0, revenue: 0 },
      offers: [],
      reservations: [],
    });
    expect(await dailySummary(staff, "2026-02-30", at)).toBeNull();
    expect(await error(dailySummary(client, formatDate(NOW), at))).toBe("errors.forbidden");
  });
});
