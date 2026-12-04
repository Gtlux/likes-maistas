import { Prisma, type Reservation } from "@prisma/client";

import { audit } from "@/server/admin/audit";

type Tx = Prisma.TransactionClient;

/**
 * Grąžina rezervacijos kiekį pasiūlymui, jei jis dar ACTIVE arba SOLD_OUT (SOLD_OUT → ACTIVE, R18, R24).
 * Uždarytam, atšauktam ar pašalintam pasiūlymui kiekis nebegrąžinamas.
 */
export async function returnQuantity(tx: Tx, offerId: number, quantity: number, now: Date) {
  await tx.$executeRaw`
    UPDATE "pasiūlymas"
    SET "likęs_kiekis" = "likęs_kiekis" + ${quantity},
        "būsena" = 'aktyvus',
        "būsenos_laikas" = CASE WHEN "būsena" = 'išparduotas' THEN ${now} ELSE "būsenos_laikas" END,
        "atnaujinta" = ${now}
    WHERE id = ${offerId} AND "būsena" IN ('aktyvus', 'išparduotas')`;
}

/**
 * Neapmokėta rezervacija → FAILED, mokėjimas → FAILED (R21, R22, R34 1 žingsnis).
 * Grąžina `true`, jei būsena pakeista (kartotinis kvietimas nieko nedaro). PaymentIntent atšaukiamas po transakcijos.
 */
export async function failPendingReservation(
  tx: Tx,
  reservation: Pick<Reservation, "id" | "offerId" | "quantity">,
  reason: string,
  now: Date,
  options: { returnQuantity?: boolean; userId?: number | null } = {},
): Promise<boolean> {
  const r = await tx.reservation.updateMany({
    where: { id: reservation.id, status: "PENDING_PAYMENT" },
    data: { status: "FAILED", cancelledAt: now },
  });
  if (r.count === 0) return false;
  await tx.payment.updateMany({
    where: { reservationId: reservation.id, status: "PENDING" },
    data: { status: "FAILED", reason },
  });
  if (options.returnQuantity !== false) await returnQuantity(tx, reservation.offerId, reservation.quantity, now);
  await audit(
    {
      userId: options.userId ?? null,
      action: "rezervacija_nepavyko",
      entityType: "rezervacija",
      entityId: reservation.id,
      data: { reason },
    },
    tx,
  );
  return true;
}

/**
 * Apmokėta rezervacija → CANCELLED, mokėjimas → REFUNDING (R24, R17). Pats grąžinimas – `processRefund` po transakcijos.
 * Grąžina mokėjimo ID arba `null`, jei rezervacija jau nebe PAID.
 */
export async function cancelPaidReservation(
  tx: Tx,
  reservation: Pick<Reservation, "id" | "offerId" | "quantity">,
  reason: string,
  now: Date,
  options: { returnQuantity?: boolean; userId?: number | null } = {},
): Promise<number | null> {
  const r = await tx.reservation.updateMany({
    where: { id: reservation.id, status: "PAID" },
    data: { status: "CANCELLED", cancelledAt: now },
  });
  if (r.count === 0) return null;
  const payment = await tx.payment.findUnique({ where: { reservationId: reservation.id } });
  if (payment && payment.status === "SUCCEEDED") {
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "REFUNDING", reason, refundAttempts: 0 },
    });
  }
  if (options.returnQuantity !== false) await returnQuantity(tx, reservation.offerId, reservation.quantity, now);
  await audit(
    {
      userId: options.userId ?? null,
      action: "rezervacija_atšaukta",
      entityType: "rezervacija",
      entityId: reservation.id,
      data: { reason, grąžinimas: !!payment },
    },
    tx,
  );
  return payment?.id ?? null;
}
