import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST as cronTick } from "@/app/api/cron/tick/route";
import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";
import { runTick } from "@/server/cron";
import { setEmailSender } from "@/server/notifications/email";
import { FakeEmailSender } from "@/server/notifications/email/fake";
import { sendPickupReminders, sendPostReminders } from "@/server/notifications/reminders";
import {
  listNotifications,
  markAllRead,
  markRead,
  processEmailQueue,
  unreadCount,
} from "@/server/notifications/service";
import { getNotificationSettings, updateNotificationSettings } from "@/server/notifications/settings";
import { notificationEmailTemplate } from "@/server/notifications/templates";
import { createOffer } from "@/server/offers/service";
import { setPaymentProvider } from "@/server/payments/provider";
import { FakePaymentProvider } from "@/server/payments/provider/fake";
import { MAX_REFUND_RETRIES, processRefund, retryRefunds } from "@/server/payments/service";
import { markInactiveRestaurants } from "@/server/restaurants/service";
import { authenticate } from "@/server/users/service";
import { resetDatabase } from "../helpers/db";
import {
  createOffer as createOfferRow,
  createRestaurant,
  createUser,
  lastEmailTo,
  PASSWORD,
} from "../helpers/factories";

const NOW = new Date("2026-11-22T10:00:00Z"); // 12:00 Vilniuje
const at = (ms: number) => new Date(NOW.getTime() + ms);
const MIN = 60_000;

class FailingSender extends FakeEmailSender {
  async send(): Promise<void> {
    throw new Error("El. paštas nepasiekiamas");
  }
}

beforeEach(async () => {
  await resetDatabase();
  setEmailSender(undefined);
  setPaymentProvider(undefined);
});
afterAll(async () => {
  setEmailSender(undefined);
  setPaymentProvider(undefined);
  await prisma.$disconnect();
});

async function error(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof DomainError) return { code: e.code, fields: e.fieldErrors ?? {} };
    throw e;
  }
  throw new Error("Tikėtasi klaidos");
}

const offerInput = {
  title: "Kepinių rinkinys",
  description: "Šios dienos kepiniai",
  allergens: ["GLUTEN"],
  quantity: "10",
  originalPrice: "8,00",
  discountPrice: "3,50",
  pickupStart: "2026-11-22T18:00",
  pickupEnd: "2026-11-22T20:00",
  photoUrl: "",
};

async function staffOf(restaurant: { id: number }) {
  return createUser({ role: "RESTAURANT", restaurantId: restaurant.id });
}

describe("TS36: pranešimų nustatymai (R33)", () => {
  it("klientas išsaugo vietą su sutikimu; be sutikimo vieta ištrinama", async () => {
    const client = await createUser();
    expect(await getNotificationSettings(client)).toEqual({ lat: null, lng: null, radiusKm: 3, emailConsent: false });

    const saved = await updateNotificationSettings(client, {
      locationConsent: true,
      address: "",
      lat: 54.7,
      lng: 25.3,
      radiusKm: 5,
      emailConsent: true,
    });
    expect(saved).toEqual({ lat: 54.7, lng: 25.3, radiusKm: 5, emailConsent: true });
    expect(await getNotificationSettings(client)).toEqual(saved);

    // Be naujos vietos – paliekama išsaugota
    const kept = await updateNotificationSettings(client, {
      locationConsent: true,
      address: "",
      lat: null,
      lng: null,
      radiusKm: 7,
      emailConsent: false,
    });
    expect(kept).toMatchObject({ lat: 54.7, lng: 25.3, radiusKm: 7 });

    // Adresas geokoduojamas
    const byAddress = await updateNotificationSettings(client, {
      ...kept,
      locationConsent: true,
      address: "Pilies g. 1",
    });
    expect(byAddress.lat).not.toBe(54.7);

    const withdrawn = await updateNotificationSettings(client, { ...kept, locationConsent: false, address: "" });
    expect(withdrawn).toMatchObject({ lat: null, lng: null });
  });

  it("klaidos: spindulys, nerastas adresas, vieta nenurodyta; ne klientui draudžiama", async () => {
    const client = await createUser();
    const base = { locationConsent: true, address: "", lat: null, lng: null, radiusKm: 3, emailConsent: false };
    expect((await error(updateNotificationSettings(client, { ...base, radiusKm: 21 }))).fields).toEqual({
      radiusKm: "settings.radiusRange",
    });
    expect((await error(updateNotificationSettings(client, { ...base, radiusKm: 0 }))).fields.radiusKm).toBeDefined();
    expect((await error(updateNotificationSettings(client, { ...base, address: "nerastas adresas" }))).fields).toEqual({
      address: "settings.addressNotFound",
    });
    expect((await error(updateNotificationSettings(client, base))).fields).toEqual({
      address: "settings.locationRequired",
    });
    const staff = await staffOf(await createRestaurant());
    const admin = await createUser({ role: "ADMIN" });
    expect((await error(getNotificationSettings(staff))).code).toBe("errors.forbidden");
    expect((await error(updateNotificationSettings(admin, base))).code).toBe("errors.forbidden");
  });
});

describe("TS33: naujo pasiūlymo pranešimas (R30)", () => {
  it("tik klientams spindulyje; el. laiškas tik su sutikimu, siunčiamas iš eilės", async () => {
    const restaurant = await createRestaurant({
      name: "Kepykla A",
      payoutAccountId: "acct_x",
      lat: 54.687,
      lng: 25.279,
    });
    const near = await createUser({ name: "Arti" }); // ~0,5 km
    const nearNoEmail = await createUser();
    const far = await createUser(); // ~11 km, spindulys 5
    const noLocation = await createUser();
    const blocked = await createUser({ status: "BLOCKED" });
    const settings = async (u: { id: number }, lat: number | null, radiusKm: number, emailConsent: boolean) =>
      prisma.notificationSettings.create({
        data: { userId: u.id, lat, lng: lat === null ? null : 25.279, radiusKm, emailConsent },
      });
    await settings(near, 54.6915, 3, true);
    await settings(nearNoEmail, 54.69, 3, false);
    await settings(far, 54.787, 5, true);
    await settings(noLocation, null, 20, true);
    await settings(blocked, 54.687, 3, true);

    const offer = await createOffer(await staffOf(restaurant), offerInput, NOW);
    const sent = await prisma.notification.findMany({ where: { type: "NEW_OFFER" }, orderBy: { recipientId: "asc" } });
    expect(sent.map((n) => n.recipientId)).toEqual([near.id, nearNoEmail.id]);
    expect(sent[0]).toMatchObject({ emailRequired: true, emailSent: false, link: `/pasiulymai/${offer.id}` });
    expect(sent[0].text).toBe("„Kepykla A“ paskelbė „Kepinių rinkinys“ (0,5 km).");
    expect(sent[1]).toMatchObject({ emailRequired: false });

    expect(await processEmailQueue()).toBe(1);
    expect((await lastEmailTo(near.email))?.subject).toBe("Naujas pasiūlymas netoliese");
    expect(await lastEmailTo(nearNoEmail.email)).toBeNull();
    expect(await processEmailQueue()).toBe(0);
  });
});

describe("TS35: pranešimų sąsaja (R32)", () => {
  it("neperskaitytų skaičius, atidarius – perskaitytas, „Pažymėti visus“; svetimo keisti negalima", async () => {
    const client = await createUser();
    const other = await createUser();
    const mk = (recipientId: number, link?: string) =>
      prisma.notification.create({ data: { recipientId, type: "REFUND_DONE", text: "Tekstas", link } });
    const a = await mk(client.id, "/rezervacijos");
    await mk(client.id);
    await mk(client.id);
    const foreign = await mk(other.id);

    expect(await unreadCount(client.id)).toBe(3);
    expect(await markRead(client.id, a.id)).toBe("/rezervacijos");
    expect(await unreadCount(client.id)).toBe(2);
    expect(await markRead(client.id, foreign.id)).toBeNull();
    expect(await unreadCount(other.id)).toBe(1);
    expect(await markAllRead(client.id)).toBe(2);
    expect(await unreadCount(client.id)).toBe(0);
    expect(await unreadCount(other.id)).toBe(1);
    expect((await listNotifications(client.id)).map((n) => n.read)).toEqual([true, true, true]);
  });
});

describe("R34 7 žingsnis: el. laiškų eilė (PT5)", () => {
  it("el. paštui neveikiant laiškas lieka eilėje ir išsiunčiamas vėliau", async () => {
    const client = await createUser();
    await prisma.notification.create({
      data: {
        recipientId: client.id,
        type: "REFUND_DONE",
        text: "Grąžinta 3,50 €.",
        emailRequired: true,
        link: "/rezervacijos",
      },
    });
    setEmailSender(new FailingSender());
    expect(await processEmailQueue()).toBe(0);
    setEmailSender(undefined);
    expect(await processEmailQueue()).toBe(1);
    const mail = await lastEmailTo(client.email);
    expect(mail?.text).toContain("Grąžinta 3,50 €.");
    expect(mail?.text).toContain(`${getConfig().APP_URL}/rezervacijos`);
  });

  it("PN6: react-email šablonas – tema, tekstas ir nuoroda; vartotojo tekstas nevykdomas", async () => {
    const t = await notificationEmailTemplate("Priminimas", "Jonas", "Kodas <b>K7P2QX</b>", "https://x.lt/r");
    expect(t.subject).toBe("Priminimas");
    expect(t.html).toContain('lang="lt"');
    expect(t.html).toContain("Kodas &lt;b&gt;K7P2QX&lt;/b&gt;");
    expect(t.html).toContain('href="https://x.lt/r"');
    expect(t.text).toContain("Atidaryti platformoje: https://x.lt/r");
  });
});

describe("TS34: priminimai (R31)", () => {
  it("klientui likus 30 min. iki pradžios, vieną kartą, su adresu ir kodu", async () => {
    const restaurant = await createRestaurant({ name: "Kepykla A", address: "Gatvės g. 1, Vilnius" });
    const client = await createUser();
    const offer = await createOfferRow(restaurant.id, { pickupStart: at(45 * MIN), pickupEnd: at(120 * MIN) });
    const r = await prisma.reservation.create({
      data: {
        clientId: client.id,
        offerId: offer.id,
        quantity: 1,
        amount: 3,
        status: "PAID",
        pickupCode: "K7P2QX",
        expiresAt: NOW,
      },
    });
    await prisma.reservation.create({
      data: { clientId: client.id, offerId: offer.id, quantity: 1, amount: 3, status: "CANCELLED", expiresAt: NOW },
    });

    expect(await sendPickupReminders(NOW)).toHaveLength(0); // dar 45 min.
    const ids = await sendPickupReminders(at(16 * MIN));
    expect(ids).toHaveLength(1);
    expect(await sendPickupReminders(at(20 * MIN))).toHaveLength(0);
    const n = await prisma.notification.findUniqueOrThrow({ where: { id: ids[0] } });
    expect(n).toMatchObject({ type: "PICKUP_REMINDER", emailRequired: true, link: `/rezervacijos/${r.id}/apmoketi` });
    expect(n.text).toContain("po 29 min.");
    expect(n.text).toContain("Gatvės g. 1, Vilnius");
    expect(n.text).toContain("K7P2QX");
  });

  it("restoranui nustatytu laiku kartą per dieną", async () => {
    const restaurant = await createRestaurant({ reminderTime: "12:30" });
    const staff = await staffOf(restaurant);
    await staffOf(await createRestaurant({ reminderTime: null }));
    await staffOf(await createRestaurant({ reminderTime: "12:30", status: "INACTIVE" }));

    expect(await sendPostReminders(at(29 * MIN))).toHaveLength(0); // 12:29
    const ids = await sendPostReminders(at(31 * MIN)); // 12:31
    expect(ids).toHaveLength(1);
    expect(await sendPostReminders(at(40 * MIN))).toHaveLength(0);
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: ids[0] } })).recipientId).toBe(staff.id);
    expect(await sendPostReminders(at(24 * 60 * MIN + 35 * MIN))).toHaveLength(1); // kitą dieną
    expect(await sendPostReminders(at(2 * 24 * 60 * MIN + 2 * 60 * MIN))).toHaveLength(0); // praleista valanda
  });
});

describe("TS30: grąžinimų pakartojimai kas 15 min. (R27)", () => {
  it("3 pakartojimai → REFUND_FAILED ir pranešimas administratoriui", async () => {
    class FailingRefunds extends FakePaymentProvider {
      calls = 0;
      async refund(): Promise<never> {
        this.calls++;
        throw new Error("Stripe nepasiekiamas");
      }
    }
    const provider = new FailingRefunds();
    setPaymentProvider(provider);
    const admin = await createUser({ role: "ADMIN" });
    const restaurant = await createRestaurant();
    const offer = await createOfferRow(restaurant.id);
    const r = await prisma.reservation.create({
      data: {
        clientId: (await createUser()).id,
        offerId: offer.id,
        quantity: 1,
        amount: 3,
        status: "CANCELLED",
        expiresAt: NOW,
      },
    });
    const payment = await prisma.payment.create({
      data: { reservationId: r.id, amount: 3, providerOperationId: "pi_fake_ts30", status: "REFUNDING" },
    });

    await processRefund(payment.id, NOW); // pirmas bandymas
    expect(await retryRefunds(at(10 * MIN))).toBe(0); // dar nepraėjo 15 min.
    for (let i = 1; i <= MAX_REFUND_RETRIES; i++) expect(await retryRefunds(at(i * 15 * MIN))).toBe(1);
    expect(provider.calls).toBe(4);
    const p = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(p).toMatchObject({ status: "REFUND_FAILED", refundAttempts: 4 });
    expect(await retryRefunds(at(100 * MIN))).toBe(0);
    const n = await prisma.notification.findFirstOrThrow({ where: { recipientId: admin.id } });
    expect(n).toMatchObject({ type: "REFUND_FAILED", emailRequired: true });
  });

  it("pavykus pakartojimui – REFUNDED", async () => {
    const restaurant = await createRestaurant();
    const offer = await createOfferRow(restaurant.id);
    const r = await prisma.reservation.create({
      data: {
        clientId: (await createUser()).id,
        offerId: offer.id,
        quantity: 1,
        amount: 3,
        status: "CANCELLED",
        expiresAt: NOW,
      },
    });
    const payment = await prisma.payment.create({
      data: {
        reservationId: r.id,
        amount: 3,
        providerOperationId: "pi_fake_ok",
        status: "REFUNDING",
        refundAttempts: 1,
      },
    });
    expect(await retryRefunds(NOW)).toBe(1);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe("REFUNDED");
  });
});

describe("TS37: neaktyvūs restoranai (R14)", () => {
  it("12 mėn. be veiklos → INACTIVE su laišku; prisijungus → APPROVED", async () => {
    const old = new Date("2025-10-01T00:00:00Z");
    const idle = await createRestaurant({ createdAt: old });
    const idleStaff = await staffOf(idle);
    const withOffer = await createRestaurant({ createdAt: old });
    await createOfferRow(withOffer.id, { createdAt: new Date("2026-06-01T00:00:00Z") });
    const withReservation = await createRestaurant({ createdAt: old });
    const oldOffer = await createOfferRow(withReservation.id, { createdAt: old });
    await prisma.reservation.create({
      data: {
        clientId: (await createUser()).id,
        offerId: oldOffer.id,
        quantity: 1,
        amount: 3,
        status: "COMPLETED",
        expiresAt: NOW,
        createdAt: new Date("2026-03-01T00:00:00Z"),
      },
    });
    const recentLogin = await createRestaurant({ createdAt: old });
    await createUser({
      role: "RESTAURANT",
      restaurantId: recentLogin.id,
      lastLoginAt: new Date("2026-09-01T00:00:00Z"),
    });
    const young = await createRestaurant({ createdAt: new Date("2026-01-01T00:00:00Z") });

    expect(await markInactiveRestaurants(NOW)).toBe(1);
    const status = async (id: number) => (await prisma.restaurant.findUniqueOrThrow({ where: { id } })).status;
    expect(await status(idle.id)).toBe("INACTIVE");
    for (const r of [withOffer, withReservation, recentLogin, young]) expect(await status(r.id)).toBe("APPROVED");
    expect((await lastEmailTo(idleStaff.email))?.subject).toBe("Restoranas pažymėtas neaktyviu");
    expect(await markInactiveRestaurants(NOW)).toBe(0);

    const login = await authenticate({ email: idleStaff.email, password: PASSWORD }, NOW);
    expect(login.ok).toBe(true);
    expect(await status(idle.id)).toBe("APPROVED");
    // Prisijungimas laikomas veikla – iškart vėl nedeaktyvuojamas
    expect(await markInactiveRestaurants(at(24 * 60 * MIN))).toBe(0);
  });
});

describe("TS32, TS41: laiko užduotis /api/cron/tick (R34)", () => {
  const call = (auth?: string) =>
    cronTick(
      new Request("http://localhost/api/cron/tick", { method: "POST", headers: auth ? { authorization: auth } : {} }),
    );

  it("be slapto rakto arba su neteisingu → 401", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer neteisingas")).status).toBe(401);
    expect((await call(getConfig().CRON_SECRET)).status).toBe(401);
    const ok = await call(`Bearer ${getConfig().CRON_SECRET}`);
    expect(ok.status).toBe(200);
    expect((await ok.json()).ok).toBe(true);
  });

  it("pasibaigus atsiėmimo laikui pasiūlymas uždaromas; neaktyvumas tikrinamas kartą per parą po 03:00", async () => {
    const restaurant = await createRestaurant();
    const offer = await createOfferRow(restaurant.id, {
      pickupStart: at(-120 * MIN),
      pickupEnd: at(-MIN),
      status: "ACTIVE",
    });
    const result = await runTick(NOW);
    expect(result["pasiūlymų_uždarymas"]).toBe(1);
    expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe("CLOSED");
    expect(Object.values(result)).not.toContain("klaida");

    // 2026-12-15 01:00 Vilniuje – dar per anksti; 03:10 – vykdoma; vėliau tą dieną – nebe
    await createRestaurant({ createdAt: new Date("2025-01-01T00:00:00Z") });
    const day = (time: string) => new Date(`2026-12-15T${time}:00+02:00`);
    expect((await runTick(day("01:00")))["neaktyvumas"]).toBe("praleista");
    expect((await runTick(day("03:10")))["neaktyvumas"]).toBe(1);
    expect((await runTick(day("04:00")))["neaktyvumas"]).toBe("praleista");
  });
});
