import { Prisma } from "@prisma/client";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { serverT } from "@/lib/i18n-server";
import { audit, auditError } from "@/server/admin/audit";
import { deliverEmails, notify, notifyAdmins } from "@/server/notifications/service";
import { failPendingReservation } from "@/server/reservations/internal";
import { generatePickupCode } from "@/server/reservations/pickup-code";
import { calculateCommission } from "./commission";
import { getPaymentProvider, type PaymentEvent } from "./provider";

type Tx = Prisma.TransactionClient;

/** R27: po pirmo bandymo dar 3 pakartojimai, tada REFUND_FAILED. */
export const MAX_REFUND_RETRIES = 3;
/** R27: nepavykęs grąžinimas kartojamas kas 15 min. */
export const REFUND_RETRY_INTERVAL_MS = 15 * 60 * 1000;

const money = (v: Prisma.Decimal | number) => formatPrice(Number(v), getConfig().APP_CURRENCY);

// ---------- R23 atsiėmimo kodas ----------

/** Kodas, unikalus tarp to restorano PAID rezervacijų (tikrinama transakcijoje, kartojama, jei užimtas). */
async function uniquePickupCode(tx: Tx, restaurantId: number): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = generatePickupCode();
    const taken = await tx.reservation.findFirst({
      where: { pickupCode: code, status: "PAID", offer: { restaurantId } },
      select: { id: true },
    });
    if (!taken) return code;
  }
  throw new Error("Nepavyko sugeneruoti unikalaus atsiėmimo kodo");
}

// ---------- R27 grąžinimai ----------

async function finalizeRefund(tx: Tx, paymentId: number, refundId: string, now: Date): Promise<number | null> {
  const r = await tx.payment.updateMany({
    where: { id: paymentId, status: { in: ["REFUNDING", "REFUND_FAILED"] } },
    data: { status: "REFUNDED", refundId, refundedAt: now },
  });
  if (r.count === 0) return null;
  const p = await tx.payment.findUniqueOrThrow({
    where: { id: paymentId },
    include: { reservation: { include: { offer: { select: { title: true } } } } },
  });
  await audit({ action: "grąžinimas_atliktas", entityType: "mokėjimas", entityId: paymentId, data: { refundId } }, tx);
  return notify(
    {
      recipientId: p.reservation.clientId,
      type: "REFUND_DONE",
      text: serverT()("notifications.text.refundDone", { amount: money(p.amount), title: p.reservation.offer.title }),
      link: "/rezervacijos",
      emailRequired: true,
    },
    tx,
  );
}

async function recordRefundFailure(paymentId: number, error: string, now: Date): Promise<number[]> {
  return prisma.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId } });
    if (!p || p.status !== "REFUNDING") return [];
    const attempts = p.refundAttempts + 1;
    const failed = attempts > MAX_REFUND_RETRIES;
    await tx.payment.update({
      where: { id: paymentId },
      // refundId išvalomas: kitas bandymas kuria naują grąžinimą (nauju idempotency raktu)
      data: { refundAttempts: attempts, refundId: null, ...(failed ? { status: "REFUND_FAILED" } : {}) },
    });
    await audit(
      {
        action: failed ? "grąžinimas_nepavyko_galutinai" : "grąžinimas_nepavyko",
        entityType: "mokėjimas",
        entityId: paymentId,
        data: { bandymai: attempts, klaida: error },
        at: now,
      },
      tx,
    );
    if (!failed) return [];
    return notifyAdmins(
      {
        type: "REFUND_FAILED",
        text: serverT()("notifications.text.refundFailedAdmin", {
          amount: money(p.amount),
          reservation: p.reservationId,
          operation: p.providerOperationId,
        }),
        emailRequired: true,
      },
      tx,
    );
  });
}

/**
 * Inicijuoja grąžinimą mokėjimui REFUNDING būsenoje. Klaidos neišmetamos: nepavykęs grąžinimas
 * lieka eilėje pakartojimui (7 etape – kas 15 min.), po 3 pakartojimų – REFUND_FAILED.
 */
export async function processRefund(paymentId: number, now = new Date()): Promise<void> {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.status !== "REFUNDING") return;
  let ids: number[] = [];
  try {
    const result = await getPaymentProvider().refund(
      payment.providerOperationId,
      `grazinimas-${payment.id}-${payment.refundAttempts}`,
    );
    if (result.status === "succeeded") {
      const id = await prisma.$transaction((tx) => finalizeRefund(tx, payment.id, result.id, now));
      if (id) ids = [id];
    } else if (result.status === "pending") {
      // Patvirtinimas ateis per `refund.updated` webhook
      await prisma.payment.update({ where: { id: payment.id }, data: { refundId: result.id } });
    } else {
      ids = await recordRefundFailure(payment.id, "teikėjas atmetė grąžinimą", now);
    }
  } catch (e) {
    ids = await recordRefundFailure(payment.id, e instanceof Error ? e.message : String(e), now);
  }
  await deliverEmails(ids);
}

/** Atšaukia PaymentIntent po transakcijos; klaida tik registruojama (galiojimas baigsis ir Stripe pusėje). */
export async function cancelPaymentIntentSafely(paymentIntentId: string | null | undefined) {
  if (!paymentIntentId) return;
  try {
    await getPaymentProvider().cancelPaymentIntent(paymentIntentId);
  } catch (e) {
    await auditError("paymentIntent_atšaukimas", e);
  }
}

// ---------- R22 webhook įvykiai ----------

export type EventResult = "processed" | "duplicate" | "ignored";

type AfterCommit = { notificationIds: number[]; refundPaymentIds: number[]; failedRefundPaymentIds: number[] };

/**
 * Apdoroja patikrintą teikėjo įvykį. Tas pats įvykis apdorojamas tik kartą (PT4): įvykio ID
 * įrašomas `apdoroti_įvykiai` toje pačioje transakcijoje, o būsenų keitimai turi sąlygas.
 */
export async function handlePaymentEvent(event: PaymentEvent, now = new Date()): Promise<EventResult> {
  if (event.type === "ignored") return "ignored";
  const after: AfterCommit = { notificationIds: [], refundPaymentIds: [], failedRefundPaymentIds: [] };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.processedEvent.create({ data: { id: event.id, type: event.type } });
      const payment = await tx.payment.findUnique({
        where: { providerOperationId: event.paymentIntentId },
        include: { reservation: { include: { offer: { include: { restaurant: true } } } } },
      });
      if (!payment) return;
      switch (event.type) {
        case "payment_succeeded":
          await onSucceeded(tx, payment, now, after);
          break;
        case "payment_failed":
          await failPendingReservation(tx, payment.reservation, event.reason ?? "Mokėjimas atmestas", now);
          break;
        case "refund_succeeded": {
          const id = await finalizeRefund(tx, payment.id, event.refundId, now);
          if (id) after.notificationIds.push(id);
          break;
        }
        case "refund_failed":
          // Užregistruojama po transakcijos (skaitiklis ir REFUND_FAILED)
          after.failedRefundPaymentIds.push(payment.id);
          break;
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return "duplicate";
    throw e;
  }
  for (const id of after.failedRefundPaymentIds) {
    after.notificationIds.push(...(await recordRefundFailure(id, "refund.updated: nepavyko", now)));
  }
  for (const id of after.refundPaymentIds) await processRefund(id, now);
  await deliverEmails(after.notificationIds);
  return "processed";
}

type PaymentWithReservation = Prisma.PaymentGetPayload<{
  include: { reservation: { include: { offer: { include: { restaurant: true } } } } };
}>;

async function onSucceeded(tx: Tx, payment: PaymentWithReservation, now: Date, after: AfterCommit) {
  const reservation = payment.reservation;
  const offer = reservation.offer;

  if (reservation.status === "PENDING_PAYMENT" && payment.status === "PENDING") {
    const pickupCode = await uniquePickupCode(tx, offer.restaurantId);
    await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCEEDED" } });
    await tx.reservation.update({
      where: { id: reservation.id },
      data: { status: "PAID", paidAt: now, pickupCode },
    });
    await audit(
      {
        action: "mokėjimas_sėkmingas",
        entityType: "mokėjimas",
        entityId: payment.id,
        data: { rezervacija: reservation.id },
      },
      tx,
    );
    const tz = getConfig().APP_TIMEZONE;
    after.notificationIds.push(
      await notify(
        {
          recipientId: reservation.clientId,
          type: "RESERVATION_CONFIRMED",
          text: serverT()("notifications.text.reservationConfirmed", {
            title: offer.title,
            quantity: reservation.quantity,
            code: pickupCode,
            restaurant: offer.restaurant.name,
            address: offer.restaurant.address,
            date: formatDate(offer.pickupStart, tz),
            start: formatTime(offer.pickupStart, tz),
            end: formatTime(offer.pickupEnd, tz),
            amount: money(reservation.amount),
          }),
          link: `/rezervacijos/${reservation.id}/apmoketi`,
          emailRequired: true,
        },
        tx,
      ),
    );
    return;
  }

  // R22: sėkmė atėjo, kai rezervacija jau nebegalioja – pinigai grąžinami automatiškai
  if (payment.status === "PENDING" || payment.status === "FAILED") {
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "REFUNDING", refundAttempts: 0, reason: "Apmokėta pasibaigus rezervacijos galiojimui" },
    });
    await audit(
      {
        action: "mokėjimas_po_galiojimo",
        entityType: "mokėjimas",
        entityId: payment.id,
        data: { rezervacija: reservation.id, būsena: reservation.status },
      },
      tx,
    );
    after.refundPaymentIds.push(payment.id);
  }
}

// ---------- R28 išmokos ----------

/** Rezervacijų būsenos, po kurių restoranui išmokama (R28). */
const PAYOUT_RESERVATION_STATUSES = ["COMPLETED", "NO_SHOW"] as const;

/**
 * Išmoka restoranui už įvykdytą arba neatsiimtą rezervaciją (R28): komisinis, Stripe Transfer į
 * `payoutAccountId`, `payoutStatus = PAID`. Kartotinis kvietimas nieko nedaro; nepavykus išmoka lieka
 * `NOT_PAID` ir bus pakartota (7 etape – laiko užduotis). Transfer idempotentiškas pagal mokėjimo ID.
 */
export async function processPayout(paymentId: number, now = new Date()): Promise<boolean> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { reservation: { include: { offer: { include: { restaurant: true } } } } },
  });
  if (
    !payment ||
    payment.status !== "SUCCEEDED" ||
    payment.payoutStatus !== "NOT_PAID" ||
    !(PAYOUT_RESERVATION_STATUSES as readonly string[]).includes(payment.reservation.status)
  ) {
    return false;
  }
  const restaurant = payment.reservation.offer.restaurant;
  const { commission, restaurantAmount } = calculateCommission(payment.amount, getConfig().COMMISSION_PERCENT);
  try {
    if (!restaurant.payoutAccountId) throw new Error(`Restoranas ${restaurant.id} neturi išmokų sąskaitos`);
    const transfer = await getPaymentProvider().transfer({
      amount: Number(restaurantAmount),
      currency: payment.currency,
      destination: restaurant.payoutAccountId,
      paymentIntentId: payment.providerOperationId,
      idempotencyKey: `ismoka-${payment.id}`,
    });
    return await prisma.$transaction(async (tx) => {
      const r = await tx.payment.updateMany({
        where: { id: payment.id, payoutStatus: "NOT_PAID" },
        data: { payoutStatus: "PAID", paidOutAt: now, commission, restaurantAmount },
      });
      if (r.count === 0) return false;
      await audit(
        {
          action: "išmoka_atlikta",
          entityType: "mokėjimas",
          entityId: payment.id,
          data: {
            transferId: transfer.id,
            restoranas: restaurant.id,
            komisinis: commission.toString(),
            suma: restaurantAmount.toString(),
          },
        },
        tx,
      );
      return true;
    });
  } catch (e) {
    await auditError(`išmoka_${payment.id}`, e);
    return false;
  }
}

/** Visos laukiančios išmokos (R34 4 žingsnis; kviečiama ir po neatsiėmimų žymėjimo). */
export async function processPendingPayouts(now = new Date()): Promise<number> {
  const pending = await prisma.payment.findMany({
    where: {
      status: "SUCCEEDED",
      payoutStatus: "NOT_PAID",
      reservation: { status: { in: [...PAYOUT_RESERVATION_STATUSES] } },
    },
    select: { id: true },
    orderBy: { id: "asc" },
    take: 200,
  });
  let count = 0;
  for (const p of pending) if (await processPayout(p.id, now)) count++;
  return count;
}

// ---------- R27 grąžinimų pakartojimai (R34 5 žingsnis) ----------

/**
 * Pakartoja nepavykusius grąžinimus, jei nuo paskutinės nesėkmės praėjo 15 min. Grąžinimai, kurių
 * patvirtinimo laukiama iš teikėjo (`refundId` nustatytas), nekartojami. Paskutinės nesėkmės laikas –
 * iš veiksmų žurnalo (R35), atskiro stulpelio D3 modelyje nėra.
 */
export async function retryRefunds(now = new Date()): Promise<number> {
  const due = await prisma.payment.findMany({
    where: { status: "REFUNDING", refundId: null },
    select: { id: true, refundAttempts: true },
    orderBy: { id: "asc" },
    take: 100,
  });
  let count = 0;
  for (const p of due) {
    if (p.refundAttempts > 0) {
      const last = await prisma.auditLog.findFirst({
        where: { entityType: "mokėjimas", entityId: String(p.id), action: "grąžinimas_nepavyko" },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      if (last && now.getTime() - last.createdAt.getTime() < REFUND_RETRY_INTERVAL_MS) continue;
    }
    await processRefund(p.id, now);
    count++;
  }
  return count;
}
