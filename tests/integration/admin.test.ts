import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { listFailedRefunds } from "@/server/admin/refunds";
import { DomainError } from "@/server/errors";
import { listOffersForAdmin, removeOffer } from "@/server/offers/service";
import { setPaymentProvider } from "@/server/payments/provider";
import { FakePaymentProvider } from "@/server/payments/provider/fake";
import { authenticate, deleteClientAccount, listUsersForAdmin, setUserBlocked } from "@/server/users/service";
import { resetDatabase } from "../helpers/db";
import { createOffer, createRestaurant, createUser, lastEmailTo, PASSWORD } from "../helpers/factories";

const NOW = new Date();

class TrackingProvider extends FakePaymentProvider {
  cancelled: string[] = [];
  refunded: string[] = [];
  async cancelPaymentIntent(id: string) {
    this.cancelled.push(id);
  }
  async refund(id: string, key: string) {
    this.refunded.push(id);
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

async function error(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  throw new Error("Tikėtasi klaidos");
}

async function reservation(clientId: number, offerId: number, status: "PAID" | "PENDING_PAYMENT", pi: string) {
  return prisma.reservation.create({
    data: {
      clientId,
      offerId,
      quantity: 1,
      amount: 3.5,
      status,
      pickupCode: status === "PAID" ? "ABCDEF" : null,
      expiresAt: new Date(NOW.getTime() + 600_000),
      payment: {
        create: { amount: 3.5, providerOperationId: pi, status: status === "PAID" ? "SUCCEEDED" : "PENDING" },
      },
    },
  });
}

describe("TS27: administratorius pašalina pasiūlymą (R17)", () => {
  it("PAID → CANCELLED su grąžinimu, PENDING_PAYMENT → FAILED; informuoti klientai ir restoranas", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const restaurant = await createRestaurant({ name: "Kepykla A" });
    const staff = await createUser({ role: "RESTAURANT", restaurantId: restaurant.id });
    const offer = await createOffer(restaurant.id, { title: "Dienos pietūs", remainingQuantity: 3 });
    const paidClient = await createUser();
    const pendingClient = await createUser();
    const paid = await reservation(paidClient.id, offer.id, "PAID", "pi_fake_paid");
    const pending = await reservation(pendingClient.id, offer.id, "PENDING_PAYMENT", "pi_fake_pending");

    const listed = await listOffersForAdmin(admin, "pietūs", NOW);
    expect(listed.map((o) => [o.id, o.impact])).toEqual([[offer.id, { paid: 1, pendingPayment: 1 }]]);

    await removeOffer(admin, offer.id, { reason: "Neatitinka maisto saugos reikalavimų" }, NOW);
    expect(await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).toMatchObject({
      status: "REMOVED",
      reason: "Neatitinka maisto saugos reikalavimų",
    });
    const r1 = await prisma.reservation.findUniqueOrThrow({ where: { id: paid.id }, include: { payment: true } });
    expect(r1.status).toBe("CANCELLED");
    expect(r1.payment?.status).toBe("REFUNDED");
    const r2 = await prisma.reservation.findUniqueOrThrow({ where: { id: pending.id }, include: { payment: true } });
    expect(r2.status).toBe("FAILED");
    expect(provider.refunded).toEqual(["pi_fake_paid"]);
    expect(provider.cancelled).toEqual(["pi_fake_pending"]);

    const types = async (userId: number) =>
      (await prisma.notification.findMany({ where: { recipientId: userId } })).map((n) => n.type).sort();
    expect(await types(paidClient.id)).toEqual(["OFFER_REMOVED", "REFUND_DONE"]);
    expect(await types(pendingClient.id)).toEqual(["OFFER_REMOVED"]);
    const toRestaurant = await prisma.notification.findFirstOrThrow({ where: { recipientId: staff.id } });
    expect(toRestaurant.type).toBe("OFFER_REMOVED");
    expect(toRestaurant.text).toContain("Neatitinka maisto saugos reikalavimų");
    expect(toRestaurant.text).toContain("1 apmokėtos rezervacijos pinigai grąžinami klientui");
    expect((await lastEmailTo(staff.email))?.subject).toBe("Pasiūlymas pašalintas");
    // SR10: veiksmas žurnale su administratoriumi
    expect(
      await prisma.auditLog.count({
        where: { userId: admin.id, action: "pasiūlymas_pašalintas", entityId: String(offer.id) },
      }),
    ).toBe(1);

    // Galutinė būsena – antrą kartą pašalinti negalima
    expect(await error(removeOffer(admin, offer.id, { reason: "Dar kartą" }, NOW))).toBe("offers.notRemovable");
  });

  it("tik administratorius, su priežastimi; nerastas pasiūlymas", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const restaurant = await createRestaurant();
    const staff = await createUser({ role: "RESTAURANT", restaurantId: restaurant.id });
    const offer = await createOffer(restaurant.id);
    expect(await error(removeOffer(staff, offer.id, { reason: "Priežastis" }, NOW))).toBe("errors.forbidden");
    expect(await error(removeOffer(await createUser(), offer.id, { reason: "Priežastis" }, NOW))).toBe(
      "errors.forbidden",
    );
    expect(await error(removeOffer(admin, offer.id, { reason: "" }, NOW))).toBe("errors.validation");
    expect(await error(removeOffer(admin, 999_999, { reason: "Priežastis" }, NOW))).toBe("offers.notFound");
    expect(await error(listOffersForAdmin(staff))).toBe("errors.forbidden");
    const other = await createRestaurant({ name: "Kavinė B" });
    await createOffer(other.id, { title: "Salotų dėžutė" });
    expect((await listOffersForAdmin(admin, "kavinė", NOW)).map((o) => o.title)).toEqual(["Salotų dėžutė"]);
  });
});

describe("TS38: blokavimas ir atblokavimas (R8)", () => {
  it("užblokuotas negali prisijungti, PAID rezervacijos galioja; atblokavus draudimas lieka", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const ban = new Date(NOW.getTime() + 3 * 86_400_000);
    const client = await createUser({ reservationBannedUntil: ban });
    const offer = await createOffer((await createRestaurant()).id);
    const paid = await reservation(client.id, offer.id, "PAID", "pi_fake_blocked");

    await setUserBlocked(admin, client.id, true, { reason: "Pakartotinai pažeidžia taisykles" });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: client.id } })).status).toBe("BLOCKED");
    expect(await authenticate({ email: client.email, password: PASSWORD }, NOW)).toMatchObject({
      ok: false,
      reason: "blocked",
    });
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: paid.id } })).status).toBe("PAID");
    const mail = await lastEmailTo(client.email);
    expect(mail?.subject).toBe("Paskyra užblokuota");
    expect(mail?.text).toContain("Pakartotinai pažeidžia taisykles");
    expect(await error(setUserBlocked(admin, client.id, true, { reason: "Dar kartą" }))).toBe("adminUsers.notActive");

    await setUserBlocked(admin, client.id, false, { reason: "Išspręsta" });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: client.id } });
    expect(after.status).toBe("ACTIVE");
    expect(after.reservationBannedUntil).toEqual(ban);
    expect((await lastEmailTo(client.email))?.subject).toBe("Paskyra atblokuota");
    expect((await authenticate({ email: client.email, password: PASSWORD }, NOW)).ok).toBe(true);
    expect(await error(setUserBlocked(admin, client.id, false, { reason: "Dar kartą" }))).toBe("adminUsers.notBlocked");
    expect(
      await prisma.auditLog.count({
        where: { userId: admin.id, entityType: "vartotojas", entityId: String(client.id) },
      }),
    ).toBe(2);
  });

  it("restorano paskyra blokuojama; administratoriaus, ištrintos ir nepatvirtintos – ne; priežastis privaloma", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const otherAdmin = await createUser({ role: "ADMIN" });
    const staff = await createUser({ role: "RESTAURANT", restaurantId: (await createRestaurant()).id });
    const unverified = await createUser({ status: "UNVERIFIED" });
    const deleted = await createUser();
    await deleteClientAccount(deleted.id, { password: PASSWORD });

    await setUserBlocked(admin, staff.id, true, { reason: "Skundai dėl kokybės" });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: staff.id } })).status).toBe("BLOCKED");
    expect(await error(setUserBlocked(admin, otherAdmin.id, true, { reason: "Priežastis" }))).toBe(
      "adminUsers.notAllowed",
    );
    expect(await error(setUserBlocked(admin, admin.id, true, { reason: "Priežastis" }))).toBe("adminUsers.notAllowed");
    expect(await error(setUserBlocked(admin, deleted.id, true, { reason: "Priežastis" }))).toBe(
      "adminUsers.notAllowed",
    );
    expect(await error(setUserBlocked(admin, unverified.id, true, { reason: "Priežastis" }))).toBe(
      "adminUsers.notActive",
    );
    expect(await error(setUserBlocked(admin, unverified.id, true, { reason: "  " }))).toBe("errors.validation");
    expect(await error(setUserBlocked(staff, unverified.id, true, { reason: "Priežastis" }))).toBe("errors.forbidden");
  });
});

describe("Vartotojų sąrašas ir nepavykę grąžinimai", () => {
  it("paieška pagal vardą ar el. paštą, filtrai pagal rolę ir būseną", async () => {
    const admin = await createUser({ role: "ADMIN", name: "Administratorius" });
    const jonas = await createUser({ name: "Jonas Petraitis" });
    const tomas = await createUser({ name: "Tomas V.", status: "BLOCKED" });
    const kavine = await createUser({
      name: "Kavinė B",
      role: "RESTAURANT",
      restaurantId: (await createRestaurant()).id,
    });
    const ids = (users: { id: number }[]) => users.map((u) => u.id).sort((a, b) => a - b);

    expect(ids(await listUsersForAdmin(admin))).toEqual(ids([admin, jonas, tomas, kavine]));
    expect(ids(await listUsersForAdmin(admin, "", "klientai"))).toEqual(ids([jonas, tomas]));
    expect(ids(await listUsersForAdmin(admin, "", "restoranai"))).toEqual([kavine.id]);
    expect(ids(await listUsersForAdmin(admin, "", "uzblokuoti"))).toEqual([tomas.id]);
    expect(ids(await listUsersForAdmin(admin, "petrait"))).toEqual([jonas.id]);
    expect(ids(await listUsersForAdmin(admin, jonas.email.toUpperCase()))).toEqual([jonas.id]);
    expect(ids(await listUsersForAdmin(admin, "jonas", "restoranai"))).toEqual([]);
    expect(await error(listUsersForAdmin(jonas))).toBe("errors.forbidden");
  });

  it("rodomi tik REFUND_FAILED mokėjimai", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const offer = await createOffer((await createRestaurant()).id);
    const client = await createUser();
    const r1 = await reservation(client.id, offer.id, "PAID", "pi_fake_failed");
    await prisma.payment.update({
      where: { reservationId: r1.id },
      data: { status: "REFUND_FAILED", refundAttempts: 4 },
    });
    await reservation(client.id, offer.id, "PAID", "pi_fake_ok");
    const list = await listFailedRefunds(admin);
    expect(list.map((p) => p.providerOperationId)).toEqual(["pi_fake_failed"]);
    expect(list[0].reservation.client.email).toBe(client.email);
    expect(await error(listFailedRefunds(client))).toBe("errors.forbidden");
  });
});
