import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";
import { cancelOffer, searchOffers } from "@/server/offers/service";
import { getPaymentProvider, InvalidSignatureError, setPaymentProvider } from "@/server/payments/provider";
import { FakePaymentProvider, fakeWebhook } from "@/server/payments/provider/fake";
import { parseStripeEvent, signStripeEvent } from "@/server/payments/provider/stripe-events";
import { handlePaymentEvent, MAX_REFUND_RETRIES, processRefund } from "@/server/payments/service";
import { PICKUP_CODE_ALPHABET } from "@/server/reservations/pickup-code";
import {
  cancelPendingReservation,
  cancelReservationByClient,
  expireReservations,
  listClientReservations,
  reserve,
  RESERVATION_TTL_MS,
} from "@/server/reservations/service";
import { resetDatabase } from "../helpers/db";
import { createOffer, createRestaurant, createUser, lastEmailTo } from "../helpers/factories";

const NOW = new Date();
const later = (ms: number) => new Date(NOW.getTime() + ms);

class TrackingProvider extends FakePaymentProvider {
  cancelled: string[] = [];
  refunds: string[] = [];
  failRefunds = false;
  async cancelPaymentIntent(id: string) {
    this.cancelled.push(id);
  }
  async refund(id: string, key: string) {
    this.refunds.push(id);
    if (this.failRefunds) throw new Error("Stripe nepasiekiamas");
    return super.refund(id, key);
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

async function scene(offer: Parameters<typeof createOffer>[1] = {}) {
  const restaurant = await createRestaurant({ payoutAccountId: "acct_test" });
  const staff = await createUser({ role: "RESTAURANT", restaurantId: restaurant.id });
  const o = await createOffer(restaurant.id, {
    quantity: 5,
    remainingQuantity: 5,
    discountPrice: 3.5,
    pickupStart: later(3600_000),
    pickupEnd: later(7200_000),
    ...offer,
  });
  const client = await createUser();
  return { restaurant, staff, offer: o, client };
}

const offerOf = (id: number) => prisma.offer.findUniqueOrThrow({ where: { id } });
const reservationOf = (id: number) =>
  prisma.reservation.findUniqueOrThrow({ where: { id }, include: { payment: true } });

async function pay(reservationId: number, result: "succeeded" | "failed" = "succeeded") {
  const r = await reservationOf(reservationId);
  const { payload, signature } = fakeWebhook(
    result === "succeeded" ? "payment_intent.succeeded" : "payment_intent.payment_failed",
    r.payment!.providerOperationId,
    result === "failed" ? "Kortelė atmesta" : undefined,
  );
  return handlePaymentEvent(getPaymentProvider().parseWebhook(payload, signature));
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

describe("TS17: rezervavimas ir apmokėjimas (R20, R22, R23)", () => {
  it("PENDING_PAYMENT → PAID su kodu, pranešimu ir laišku", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 2 }, NOW);
    const pending = await reservationOf(reservationId);
    expect(pending).toMatchObject({ status: "PENDING_PAYMENT", quantity: 2, pickupCode: null });
    expect(Number(pending.amount)).toBe(7);
    expect(pending.expiresAt.getTime() - NOW.getTime()).toBe(RESERVATION_TTL_MS);
    expect(pending.payment).toMatchObject({ status: "PENDING" });
    expect(Number(pending.payment!.amount)).toBe(7);
    expect((await offerOf(offer.id)).remainingQuantity).toBe(3);

    expect(await pay(reservationId)).toBe("processed");
    const paid = await reservationOf(reservationId);
    expect(paid.status).toBe("PAID");
    expect(paid.paidAt).not.toBeNull();
    expect(paid.payment!.status).toBe("SUCCEEDED");
    expect(paid.pickupCode).toMatch(new RegExp(`^[${PICKUP_CODE_ALPHABET}]{6}$`));
    expect(paid.pickupCode).not.toMatch(/[01OI]/);

    const n = await prisma.notification.findFirstOrThrow({ where: { recipientId: client.id } });
    expect(n).toMatchObject({ type: "RESERVATION_CONFIRMED", emailRequired: true, emailSent: true });
    expect(n.text).toContain(paid.pickupCode!);
    expect((await lastEmailTo(client.email))?.text).toContain(paid.pickupCode!);
  });

  it("paskutinės porcijos – SOLD_OUT", async () => {
    const { offer, client } = await scene();
    await reserve(client, { offerId: offer.id, quantity: 5 }, NOW);
    expect(await offerOf(offer.id)).toMatchObject({ remainingQuantity: 0, status: "SOLD_OUT" });
  });

  it("tikrinama rolė, draudimas, pasiūlymo būsena", async () => {
    const { offer, client, staff } = await scene();
    expect(await error(reserve(staff, { offerId: offer.id, quantity: 1 }, NOW))).toBe("errors.forbidden");
    const banned = await createUser({ reservationBannedUntil: later(86_400_000) });
    expect(await error(reserve(banned, { offerId: offer.id, quantity: 1 }, NOW))).toBe("reservations.banned");
    const expiredBan = await createUser({ reservationBannedUntil: later(-1000) });
    await reserve(expiredBan, { offerId: offer.id, quantity: 1 }, NOW);
    await prisma.offer.update({ where: { id: offer.id }, data: { status: "CANCELLED" } });
    expect(await error(reserve(client, { offerId: offer.id, quantity: 1 }, NOW))).toBe("reservations.unavailable");
    expect(await error(reserve(client, { offerId: offer.id, quantity: 0 }, NOW))).toBe("errors.validation");
  });

  it("nepatvirtinto restorano pasiūlymo rezervuoti negalima", async () => {
    const { offer, client, restaurant } = await scene();
    await prisma.restaurant.update({ where: { id: restaurant.id }, data: { status: "INACTIVE" } });
    expect(await error(reserve(client, { offerId: offer.id, quantity: 1 }, NOW))).toBe("reservations.unavailable");
    expect(await prisma.reservation.count()).toBe(0);
  });

  it("mokėjimų paslaugai neveikiant rezervacija nepavyksta, kiekis grąžinamas", async () => {
    const { offer, client } = await scene();
    provider.createPaymentIntent = async () => {
      throw new Error("Stripe nepasiekiamas");
    };
    expect(await error(reserve(client, { offerId: offer.id, quantity: 2 }, NOW))).toBe("payments.unavailable");
    expect((await prisma.reservation.findFirstOrThrow()).status).toBe("FAILED");
    expect((await offerOf(offer.id)).remainingQuantity).toBe(5);
  });
});

describe("TS18–TS19: kiekis (VR5)", () => {
  it("TS18 kiekio nepakanka – rezervacija nesukuriama", async () => {
    const { offer, client } = await scene({ remainingQuantity: 2 });
    expect(await error(reserve(client, { offerId: offer.id, quantity: 3 }, NOW))).toBe("reservations.notEnough");
    expect(await prisma.reservation.count()).toBe(0);
    expect((await offerOf(offer.id)).remainingQuantity).toBe(2);
  });

  it("TS19 20 lygiagrečių rezervacijų, likutis 5 – parduota lygiai 5", async () => {
    const { offer } = await scene();
    const clients = await Promise.all(Array.from({ length: 20 }, () => createUser()));
    const results = await Promise.allSettled(clients.map((c) => reserve(c, { offerId: offer.id, quantity: 1 }, NOW)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected.every((r) => r.reason instanceof DomainError && r.reason.code === "reservations.notEnough")).toBe(
      true,
    );
    expect(await prisma.reservation.count({ where: { status: "PENDING_PAYMENT" } })).toBe(5);
    expect(await offerOf(offer.id)).toMatchObject({ remainingQuantity: 0, status: "SOLD_OUT" });
  });
});

describe("TS20–TS22: nepavykę mokėjimai", () => {
  it("TS20 neapmokėta per 10 min. → FAILED, kiekis grįžta, SOLD_OUT → ACTIVE", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 5 }, NOW);
    expect(await expireReservations(later(RESERVATION_TTL_MS - 1000))).toBe(0);
    expect(await expireReservations(later(RESERVATION_TTL_MS))).toBe(1);
    const r = await reservationOf(reservationId);
    expect(r.status).toBe("FAILED");
    expect(r.payment!.status).toBe("FAILED");
    expect(provider.cancelled).toEqual([r.payment!.providerOperationId]);
    expect(await offerOf(offer.id)).toMatchObject({ remainingQuantity: 5, status: "ACTIVE" });
    expect(await expireReservations(later(RESERVATION_TTL_MS))).toBe(0);
  });

  it("paieška „tingiai“ grąžina pasibaigusių rezervacijų kiekį", async () => {
    const { offer, client } = await scene();
    await reserve(client, { offerId: offer.id, quantity: 5 }, NOW);
    const r = await searchOffers({ lat: 54.687, lng: 25.279, radius: 3, pickup: "any" }, later(RESERVATION_TTL_MS + 1));
    expect(r.items.map((i) => i.id)).toEqual([offer.id]);
  });

  it("TS21 klientas spaudžia „Atšaukti“ → FAILED", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 2 }, NOW);
    const other = await createUser();
    expect(await error(cancelPendingReservation(other, reservationId, NOW))).toBe("reservations.notFound");
    await cancelPendingReservation(client, reservationId, NOW);
    expect((await reservationOf(reservationId)).status).toBe("FAILED");
    expect((await offerOf(offer.id)).remainingQuantity).toBe(5);
    expect(provider.cancelled).toHaveLength(1);
    expect(await error(cancelPendingReservation(client, reservationId, NOW))).toBe("reservations.notPending");
  });

  it("TS22 mokėjimas atmestas → FAILED", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 2 }, NOW);
    await pay(reservationId, "failed");
    const r = await reservationOf(reservationId);
    expect(r.status).toBe("FAILED");
    expect(r.payment).toMatchObject({ status: "FAILED", reason: "Kortelė atmesta" });
    expect((await offerOf(offer.id)).remainingQuantity).toBe(5);
  });
});

describe("TS23–TS24: webhook", () => {
  it("TS23 neteisingas parašas atmetamas", () => {
    const { payload, signature } = fakeWebhook("payment_intent.succeeded", "pi_x");
    expect(() => getPaymentProvider().parseWebhook(payload, null)).toThrow(InvalidSignatureError);
    expect(() => getPaymentProvider().parseWebhook(payload.replace("pi_x", "pi_y"), signature)).toThrow(
      InvalidSignatureError,
    );
    expect(() => getPaymentProvider().parseWebhook(payload, "t=1,v1=blogas")).toThrow(InvalidSignatureError);
    // Stripe formatas su kitu raktu
    const signed = signStripeEvent(
      { id: "evt_1", type: "payment_intent.succeeded", data: { object: { id: "pi_1" } } },
      "whsec_a",
    );
    expect(parseStripeEvent(signed.payload, signed.signature, "whsec_a")).toMatchObject({
      type: "payment_succeeded",
      paymentIntentId: "pi_1",
    });
    expect(() => parseStripeEvent(signed.payload, signed.signature, "whsec_b")).toThrow(InvalidSignatureError);
  });

  it("TS23 tas pats įvykis apdorojamas vieną kartą", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 1 }, NOW);
    const r = await reservationOf(reservationId);
    const { payload, signature } = fakeWebhook("payment_intent.succeeded", r.payment!.providerOperationId);
    const event = getPaymentProvider().parseWebhook(payload, signature);
    const results = await Promise.all([handlePaymentEvent(event), handlePaymentEvent(event)]);
    expect(results.sort()).toEqual(["duplicate", "processed"]);
    expect(await handlePaymentEvent(event)).toBe("duplicate");
    expect(await prisma.notification.count({ where: { type: "RESERVATION_CONFIRMED" } })).toBe(1);
    // Kitas įvykis tam pačiam mokėjimui būsenos nebekeičia
    await pay(reservationId);
    expect(await prisma.notification.count({ where: { type: "RESERVATION_CONFIRMED" } })).toBe(1);
    expect((await reservationOf(reservationId)).status).toBe("PAID");
  });

  it("TS24 sėkmė po galiojimo pabaigos → automatinis grąžinimas", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 1 }, NOW);
    await expireReservations(later(RESERVATION_TTL_MS));
    await pay(reservationId);
    const r = await reservationOf(reservationId);
    expect(r.status).toBe("FAILED");
    expect(r.payment!.status).toBe("REFUNDED");
    expect(r.payment!.refundId).toMatch(/^re_fake_/);
    expect(provider.refunds).toEqual([r.payment!.providerOperationId]);
    expect(await prisma.notification.count({ where: { recipientId: client.id, type: "REFUND_DONE" } })).toBe(1);
  });
});

describe("TS25: kliento atšaukimas (R24, R27)", () => {
  it("iki pradžios – grąžinimas, kiekis grįžta, SOLD_OUT → ACTIVE", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 5 }, NOW);
    await pay(reservationId);
    expect((await offerOf(offer.id)).status).toBe("SOLD_OUT");
    await cancelReservationByClient(client, reservationId, NOW);
    const r = await reservationOf(reservationId);
    expect(r.status).toBe("CANCELLED");
    expect(r.cancelledAt).not.toBeNull();
    expect(r.payment).toMatchObject({ status: "REFUNDED" });
    expect(await offerOf(offer.id)).toMatchObject({ remainingQuantity: 5, status: "ACTIVE" });
    const types = (await prisma.notification.findMany({ where: { recipientId: client.id } })).map((n) => n.type);
    expect(types).toEqual(expect.arrayContaining(["RESERVATION_CANCELLED", "REFUND_DONE"]));
  });

  it("po pradžios, neapmokėtos ar svetimos – draudžiama", async () => {
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 1 }, NOW);
    expect(await error(cancelReservationByClient(client, reservationId, NOW))).toBe("reservations.notCancellable");
    await pay(reservationId);
    expect(await error(cancelReservationByClient(await createUser(), reservationId, NOW))).toBe(
      "reservations.notFound",
    );
    expect(await error(cancelReservationByClient(client, reservationId, later(3600_000)))).toBe("reservations.tooLate");
    expect((await reservationOf(reservationId)).status).toBe("PAID");
  });

  it("nepavykęs grąžinimas kartojamas, po 3 pakartojimų – REFUND_FAILED ir pranešimas administratoriui", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const { offer, client } = await scene();
    const { reservationId } = await reserve(client, { offerId: offer.id, quantity: 1 }, NOW);
    await pay(reservationId);
    provider.failRefunds = true;
    await cancelReservationByClient(client, reservationId, NOW);
    let p = (await reservationOf(reservationId)).payment!;
    expect(p).toMatchObject({ status: "REFUNDING", refundAttempts: 1 });
    for (let i = 0; i < MAX_REFUND_RETRIES; i++) await processRefund(p.id, NOW);
    p = (await reservationOf(reservationId)).payment!;
    expect(p).toMatchObject({ status: "REFUND_FAILED", refundAttempts: MAX_REFUND_RETRIES + 1 });
    expect(provider.refunds).toHaveLength(MAX_REFUND_RETRIES + 1);
    expect(await prisma.notification.count({ where: { recipientId: admin.id, type: "REFUND_FAILED" } })).toBe(1);
    await processRefund(p.id, NOW); // nebekartojama
    expect(provider.refunds).toHaveLength(MAX_REFUND_RETRIES + 1);
  });
});

describe("TS26: darbuotojas atšaukia pasiūlymą (R17)", () => {
  it("PAID → CANCELLED su grąžinimu, PENDING_PAYMENT → FAILED, klientai informuoti", async () => {
    const { offer, client, staff } = await scene();
    const other = await createUser();
    const paid = await reserve(client, { offerId: offer.id, quantity: 2 }, NOW);
    await pay(paid.reservationId);
    const pending = await reserve(other, { offerId: offer.id, quantity: 1 }, NOW);

    await cancelOffer(staff, offer.id, { reason: "Baigėsi produktai" }, NOW);
    const a = await reservationOf(paid.reservationId);
    const b = await reservationOf(pending.reservationId);
    expect(a.status).toBe("CANCELLED");
    expect(a.payment!.status).toBe("REFUNDED");
    expect(b.status).toBe("FAILED");
    expect(b.payment!.status).toBe("FAILED");
    expect(provider.cancelled).toEqual([b.payment!.providerOperationId]);
    expect(await offerOf(offer.id)).toMatchObject({ status: "CANCELLED", remainingQuantity: 2 });

    const n1 = await prisma.notification.findFirstOrThrow({
      where: { recipientId: client.id, type: "OFFER_CANCELLED" },
    });
    expect(n1.text).toContain("Baigėsi produktai");
    expect(n1.text).toContain("7,00 €");
    expect(await prisma.notification.count({ where: { recipientId: other.id, type: "OFFER_CANCELLED" } })).toBe(1);
    expect((await lastEmailTo(other.email))?.subject).toBeTruthy();
  });
});

describe("Mano rezervacijos", () => {
  it("filtrai ir tik savos", async () => {
    const { offer, client } = await scene();
    const a = await reserve(client, { offerId: offer.id, quantity: 1 }, NOW);
    await pay(a.reservationId);
    const b = await reserve(client, { offerId: offer.id, quantity: 1 }, NOW);
    await cancelPendingReservation(client, b.reservationId, NOW);
    await reserve(await createUser(), { offerId: offer.id, quantity: 1 }, NOW);
    expect(await listClientReservations(client, "visos", NOW)).toHaveLength(2);
    expect((await listClientReservations(client, "aktyvios", NOW)).map((r) => r.id)).toEqual([a.reservationId]);
    expect((await listClientReservations(client, "istorija", NOW)).map((r) => r.id)).toEqual([b.reservationId]);
  });
});
