import { Prisma, type ReservationStatus, type User } from "@prisma/client";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { serverT } from "@/lib/i18n-server";
import { reserveSchema, type ReservationFilter } from "@/lib/validation/reservations";
import { audit, auditError } from "@/server/admin/audit";
import { DomainError } from "@/server/errors";
import { deliverEmails, notify } from "@/server/notifications/service";
import { getPaymentProvider } from "@/server/payments/provider";
import { cancelPaymentIntentSafely, processPayout, processRefund } from "@/server/payments/service";
import { parse } from "@/server/validation";
import { cancelPaidReservation, failPendingReservation } from "./internal";

/** R20: rezervacija galioja 10 min. – per tiek laiko ją reikia apmokėti. */
export const RESERVATION_TTL_MS = 10 * 60 * 1000;

/** R26: 3 neatsiėmimai per 30 dienų → draudimas rezervuoti 7 dienas. */
export const NO_SHOW_BAN_LIMIT = 3;
export const NO_SHOW_WINDOW_MS = 30 * 86_400_000;
export const RESERVATION_BAN_MS = 7 * 86_400_000;

export const ACTIVE_STATUSES: ReservationStatus[] = ["PENDING_PAYMENT", "PAID"];

function requireClient(user: User) {
  if (user.role !== "CLIENT" || user.status !== "ACTIVE") throw new DomainError("errors.forbidden");
}

// ---------- R20 rezervavimas ----------

/**
 * R20 (D3 10 pav.): klientas be draudimo, pasiūlymas ACTIVE, kiekio pakanka. Kiekis mažinamas atomiškai
 * viena UPDATE užklausa (VR5), sukuriama PENDING_PAYMENT rezervacija ir PaymentIntent.
 */
export async function reserve(user: User, input: unknown, now = new Date()): Promise<{ reservationId: number }> {
  requireClient(user);
  const { offerId, quantity } = parse(reserveSchema, input);
  await expireReservations(now);
  await markNoShows(now);
  // Draudimas skaitomas iš DB – jis galėjo atsirasti ką tik pažymėjus neatsiėmimus
  const fresh = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { reservationBannedUntil: true },
  });
  if (fresh.reservationBannedUntil && fresh.reservationBannedUntil > now) throw new DomainError("reservations.banned");

  const reservation = await prisma.$transaction(async (tx) => {
    const updated = await tx.$queryRaw<{ id: number; likęs_kiekis: number; nuolaidos_kaina: Prisma.Decimal }[]>`
      UPDATE "pasiūlymas" p
      SET "likęs_kiekis" = p."likęs_kiekis" - ${quantity}, "atnaujinta" = ${now}
      FROM "restoranas" r
      WHERE p.id = ${offerId}
        AND r.id = p."restorano_id"
        AND r."reg_būsena" = 'patvirtintas'
        AND p."būsena" = 'aktyvus'
        AND p."atsiėmimo_pabaiga" > ${now}
        AND p."likęs_kiekis" >= ${quantity}
      RETURNING p.id, p."likęs_kiekis", p."nuolaidos_kaina"`;
    if (updated.length === 0) {
      const offer = await tx.offer.findUnique({
        where: { id: offerId },
        select: { status: true, pickupEnd: true, restaurant: { select: { status: true } } },
      });
      const open =
        offer?.restaurant.status === "APPROVED" &&
        (offer.status === "ACTIVE" || offer.status === "SOLD_OUT") &&
        offer.pickupEnd > now;
      if (!open) throw new DomainError("reservations.unavailable");
      throw new DomainError("reservations.notEnough");
    }
    const { likęs_kiekis: remaining, nuolaidos_kaina: price } = updated[0];
    if (remaining === 0) {
      await tx.offer.update({ where: { id: offerId }, data: { status: "SOLD_OUT", statusChangedAt: now } });
    }
    const created = await tx.reservation.create({
      data: {
        clientId: user.id,
        offerId,
        quantity,
        amount: new Prisma.Decimal(price).mul(quantity),
        status: "PENDING_PAYMENT",
        expiresAt: new Date(now.getTime() + RESERVATION_TTL_MS),
      },
    });
    await audit(
      {
        userId: user.id,
        action: "rezervacija_sukurta",
        entityType: "rezervacija",
        entityId: created.id,
        data: { quantity },
      },
      tx,
    );
    return created;
  });

  // Išorinė paslauga – už transakcijos ribų, kad pasiūlymo eilutė nebūtų užrakinta laukiant Stripe.
  try {
    const intent = await getPaymentProvider().createPaymentIntent({
      amount: Number(reservation.amount),
      currency: getConfig().APP_CURRENCY,
      reservationId: reservation.id,
      idempotencyKey: `rezervacija-${reservation.id}`,
    });
    await prisma.payment.create({
      data: {
        reservationId: reservation.id,
        amount: reservation.amount,
        currency: getConfig().APP_CURRENCY,
        providerOperationId: intent.id,
        status: "PENDING",
      },
    });
  } catch (e) {
    await auditError("paymentIntent_sukūrimas", e);
    await prisma.$transaction((tx) =>
      failPendingReservation(tx, reservation, "Mokėjimų paslauga nepasiekiama", now, { userId: user.id }),
    );
    throw new DomainError("payments.unavailable");
  }
  return { reservationId: reservation.id };
}

// ---------- R21, R34: neapmokėtos rezervacijos ----------

/** Pasibaigusios neapmokėtos rezervacijos → FAILED, kiekis grąžinamas (R34 1 žingsnis, kviečiama ir „tingiai“). */
export async function expireReservations(now = new Date()): Promise<number> {
  const expired = await prisma.reservation.findMany({
    where: { status: "PENDING_PAYMENT", expiresAt: { lte: now } },
    select: { id: true, offerId: true, quantity: true, payment: { select: { providerOperationId: true } } },
    take: 200,
  });
  let count = 0;
  for (const r of expired) {
    const changed = await prisma.$transaction((tx) => failPendingReservation(tx, r, "Neapmokėta per 10 min.", now));
    if (changed) {
      count++;
      await cancelPaymentIntentSafely(r.payment?.providerOperationId);
    }
  }
  return count;
}

// ---------- R26 neatsiėmimas ----------

/**
 * Pasibaigus atsiėmimo laikui PAID → NO_SHOW (pinigai negrąžinami), restoranui inicijuojama išmoka (R26, R28).
 * Jei klientas per 30 d. turi 3 neatsiėmimus – draudimas rezervuoti 7 d. ir pranešimas.
 * R34 3 žingsnis; kviečiama ir „tingiai“ prieš rezervavimą, sąrašus ir kodo patikrinimą.
 */
export async function markNoShows(now = new Date()): Promise<number> {
  const due = await prisma.reservation.findMany({
    where: { status: "PAID", offer: { pickupEnd: { lte: now } } },
    select: { id: true, clientId: true, payment: { select: { id: true } } },
    orderBy: { id: "asc" },
    take: 200,
  });
  const notificationIds: number[] = [];
  const paymentIds: number[] = [];
  for (const r of due) {
    const notificationId = await prisma.$transaction(async (tx) => {
      const changed = await tx.reservation.updateMany({
        where: { id: r.id, status: "PAID" },
        data: { status: "NO_SHOW" },
      });
      if (changed.count === 0) return undefined;
      await audit({ action: "rezervacija_neatsiimta", entityType: "rezervacija", entityId: r.id }, tx);
      return (await banAfterNoShows(tx, r.clientId, now)) ?? null;
    });
    if (notificationId === undefined) continue;
    if (notificationId !== null) notificationIds.push(notificationId);
    if (r.payment) paymentIds.push(r.payment.id);
  }
  await deliverEmails(notificationIds);
  for (const id of paymentIds) await processPayout(id, now);
  return paymentIds.length;
}

/**
 * R26 draudimas. Skaičiuojami neatsiėmimai per 30 d., bet tik po ankstesnio draudimo pradžios, kad tie patys
 * neatsiėmimai antrą kartą nesukeltų draudimo. Grąžina pranešimo ID, jei draudimas paskirtas.
 */
async function banAfterNoShows(tx: Prisma.TransactionClient, clientId: number, now: Date): Promise<number | null> {
  const client = await tx.user.findUniqueOrThrow({ where: { id: clientId } });
  if (client.reservationBannedUntil && client.reservationBannedUntil > now) return null;
  let since = now.getTime() - NO_SHOW_WINDOW_MS;
  if (client.reservationBannedUntil) {
    since = Math.max(since, client.reservationBannedUntil.getTime() - RESERVATION_BAN_MS);
  }
  const count = await tx.reservation.count({
    where: { clientId, status: "NO_SHOW", offer: { pickupEnd: { gt: new Date(since), lte: now } } },
  });
  if (count < NO_SHOW_BAN_LIMIT) return null;
  const until = new Date(now.getTime() + RESERVATION_BAN_MS);
  // Sąlyginis atnaujinimas: lygiagrečiai žymint du neatsiėmimus draudimas skiriamas vieną kartą
  const updated = await tx.user.updateMany({
    where: { id: clientId, OR: [{ reservationBannedUntil: null }, { reservationBannedUntil: { lte: now } }] },
    data: { reservationBannedUntil: until },
  });
  if (updated.count === 0) return null;
  await audit(
    {
      action: "rezervavimo_draudimas",
      entityType: "vartotojas",
      entityId: clientId,
      data: { neatsiėmimai: count, iki: until.toISOString() },
    },
    tx,
  );
  return notify(
    {
      recipientId: clientId,
      type: "RESERVATION_BAN",
      text: serverT()("notifications.text.reservationBan", {
        count,
        date: formatDate(until),
        time: formatTime(until),
      }),
      link: "/rezervacijos",
      emailRequired: true,
    },
    tx,
  );
}

async function ownReservation(user: User, reservationId: number) {
  requireClient(user);
  const r = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { payment: true, offer: { include: { restaurant: true } } },
  });
  // SR3: svetima rezervacija – kaip neegzistuojanti
  if (!r || r.clientId !== user.id) throw new DomainError("reservations.notFound");
  return r;
}

/** R21: klientas apmokėjimo lange spaudžia „Atšaukti“. */
export async function cancelPendingReservation(user: User, reservationId: number, now = new Date()) {
  const r = await ownReservation(user, reservationId);
  const changed = await prisma.$transaction((tx) =>
    failPendingReservation(tx, r, "Klientas atšaukė apmokėjimą", now, { userId: user.id }),
  );
  if (!changed) throw new DomainError("reservations.notPending");
  await cancelPaymentIntentSafely(r.payment?.providerOperationId);
}

// ---------- R24 kliento atšaukimas ----------

/** R24: tik PAID ir tik iki atsiėmimo pradžios; grąžinama visa suma, kiekis grįžta. */
export async function cancelReservationByClient(user: User, reservationId: number, now = new Date()) {
  const r = await ownReservation(user, reservationId);
  if (r.status !== "PAID") throw new DomainError("reservations.notCancellable");
  if (r.offer.pickupStart <= now) throw new DomainError("reservations.tooLate");

  const { paymentId, notificationId } = await prisma.$transaction(async (tx) => {
    const paymentId = await cancelPaidReservation(tx, r, "Klientas atšaukė rezervaciją", now, { userId: user.id });
    if (paymentId === null) throw new DomainError("reservations.notCancellable");
    const notificationId = await notify(
      {
        recipientId: user.id,
        type: "RESERVATION_CANCELLED",
        text: serverT()("notifications.text.reservationCancelled", {
          title: r.offer.title,
          amount: formatPrice(Number(r.amount), getConfig().APP_CURRENCY),
        }),
        link: "/rezervacijos",
        emailRequired: true,
      },
      tx,
    );
    return { paymentId, notificationId };
  });
  await deliverEmails([notificationId]);
  await processRefund(paymentId, now);
}

// ---------- Mano rezervacijos (wfk5), apmokėjimo langas (wfk4) ----------

const FILTER_STATUSES: Record<ReservationFilter, ReservationStatus[] | undefined> = {
  visos: undefined,
  aktyvios: ACTIVE_STATUSES,
  istorija: ["COMPLETED", "CANCELLED", "NO_SHOW", "FAILED"],
};

export async function listClientReservations(user: User, filter: ReservationFilter = "visos", now = new Date()) {
  requireClient(user);
  await expireReservations(now);
  await markNoShows(now);
  const statuses = FILTER_STATUSES[filter];
  return prisma.reservation.findMany({
    where: { clientId: user.id, ...(statuses ? { status: { in: statuses } } : {}) },
    include: {
      payment: { select: { status: true } },
      offer: {
        select: {
          id: true,
          title: true,
          pickupStart: true,
          pickupEnd: true,
          restaurant: { select: { name: true, address: true } },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

/** Apmokėjimo langui: rezervacija (po „tingaus“ galiojimo patikrinimo). */
export async function getClientReservation(user: User, reservationId: number, now = new Date()) {
  await expireReservations(now);
  try {
    return await ownReservation(user, reservationId);
  } catch (e) {
    if (e instanceof DomainError) return null;
    throw e;
  }
}

/** Kliento slaptas raktas Stripe Payment Element formai. */
export async function paymentClientSecret(user: User, reservationId: number): Promise<string | null> {
  const r = await ownReservation(user, reservationId);
  if (r.status !== "PENDING_PAYMENT" || !r.payment) return null;
  return getPaymentProvider().clientSecret(r.payment.providerOperationId);
}
