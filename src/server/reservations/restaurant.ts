import type { ReservationStatus, User } from "@prisma/client";

import { prisma } from "@/lib/db";
import { localDateRange, localDayRange } from "@/lib/format";
import { pickupCodeSchema } from "@/lib/validation/reservations";
import { audit } from "@/server/admin/audit";
import { DomainError } from "@/server/errors";
import { processPayout } from "@/server/payments/service";
import { getOwnRestaurant } from "@/server/restaurants/service";
import { parse } from "@/server/validation";
import { expireReservations, markNoShows } from "./service";

/** Rezervacijos, rodomos darbuotojui (wf7, wf8): neapmokėtos ir nepavykusios nerodomos. */
export const RESTAURANT_VISIBLE_STATUSES: ReservationStatus[] = ["PAID", "COMPLETED", "NO_SHOW", "CANCELLED"];

/** Darbuotojo langams būsenos atnaujinamos „tingiai“ (R34). */
async function refreshStates(now: Date) {
  await expireReservations(now);
  await markNoShows(now);
}

export type PickupDetails = {
  id: number;
  code: string;
  clientName: string;
  clientPhone: string;
  offerTitle: string;
  quantity: number;
  amount: number;
  pickupStart: Date;
  pickupEnd: Date;
};

/** Klaida pagal rasto, bet negaliojančio kodo būseną. */
function codeError(status: ReservationStatus | undefined): DomainError {
  if (status === "COMPLETED") return DomainError.field("code", "pickupCheck.used");
  if (status === "CANCELLED") return DomainError.field("code", "pickupCheck.cancelled");
  if (status === "NO_SHOW" || status === "PAID") return DomainError.field("code", "pickupCheck.expired");
  return DomainError.field("code", "pickupCheck.invalid");
}

/**
 * R25: kodo patikrinimas. Rezervacija turi priklausyti darbuotojo restoranui, būti PAID, o atsiėmimo laikas
 * dar nepasibaigęs. Svetimo restorano kodas – kaip neteisingas (SR3).
 */
export async function checkPickupCode(user: User, input: unknown, now = new Date()): Promise<PickupDetails> {
  const restaurant = await getOwnRestaurant(user);
  const { code } = parse(pickupCodeSchema, input);
  await refreshStates(now);
  const found = await prisma.reservation.findMany({
    where: { pickupCode: code, offer: { restaurantId: restaurant.id }, status: { in: RESTAURANT_VISIBLE_STATUSES } },
    include: { client: { select: { name: true, phone: true } }, offer: true },
    orderBy: { id: "desc" },
  });
  // Kodas unikalus tik tarp PAID rezervacijų – pirmiausia ieškoma galiojančios
  const r = found.find((x) => x.status === "PAID") ?? found[0];
  if (!r || r.status !== "PAID" || r.offer.pickupEnd <= now) throw codeError(r?.status);
  return {
    id: r.id,
    code: r.pickupCode!,
    clientName: r.client.name,
    clientPhone: r.client.phone ?? "",
    offerTitle: r.offer.title,
    quantity: r.quantity,
    amount: Number(r.amount),
    pickupStart: r.offer.pickupStart,
    pickupEnd: r.offer.pickupEnd,
  };
}

/** R25: „Patvirtinti išdavimą“ – PAID → COMPLETED, `pickedUpAt`, inicijuojama išmoka (R28). */
export async function confirmPickup(user: User, reservationId: number, now = new Date()): Promise<void> {
  const restaurant = await getOwnRestaurant(user);
  const changed = await prisma.$transaction(async (tx) => {
    const r = await tx.reservation.updateMany({
      where: { id: reservationId, status: "PAID", offer: { restaurantId: restaurant.id, pickupEnd: { gt: now } } },
      data: { status: "COMPLETED", pickedUpAt: now },
    });
    if (r.count === 0) return false;
    await audit(
      { userId: user.id, action: "rezervacija_įvykdyta", entityType: "rezervacija", entityId: reservationId },
      tx,
    );
    return true;
  });
  if (!changed) {
    const r = await prisma.reservation.findFirst({
      where: { id: reservationId, offer: { restaurantId: restaurant.id } },
      select: { status: true },
    });
    throw codeError(r?.status);
  }
  const payment = await prisma.payment.findUnique({ where: { reservationId }, select: { id: true } });
  if (payment) await processPayout(payment.id, now);
}

/** Dienos pasiūlymai: atsiėmimo pradžia tą vietinę dieną (kiekvienas pasiūlymas priskiriamas vienai dienai). */
function dayOffersWhere(restaurantId: number, [from, to]: [Date, Date]) {
  return { restaurantId, pickupStart: { gte: from, lt: to } };
}

/** wf7: šiandienos rezervacijos šalia kodo patikrinimo. */
export async function listTodayReservations(user: User, now = new Date()) {
  const restaurant = await getOwnRestaurant(user);
  await refreshStates(now);
  return prisma.reservation.findMany({
    where: {
      status: { in: RESTAURANT_VISIBLE_STATUSES },
      offer: dayOffersWhere(restaurant.id, localDayRange(now, 0)),
    },
    select: { id: true, pickupCode: true, quantity: true, status: true, offer: { select: { title: true } } },
    orderBy: [{ offer: { pickupStart: "asc" } }, { id: "asc" }],
  });
}

export type DailySummary = {
  totals: { sold: number; pickedUp: number; noShow: number; cancelled: number; revenue: number };
  offers: {
    id: number;
    title: string;
    quantity: number;
    sold: number;
    pickedUp: number;
    noShow: number;
    revenue: number;
  }[];
  reservations: {
    id: number;
    code: string | null;
    offerTitle: string;
    quantity: number;
    amount: number;
    status: ReservationStatus;
  }[];
};

/**
 * R38 dienos suvestinė: parduotos (PAID, COMPLETED, NO_SHOW), atsiimtos, neatsiimtos ir atšauktos porcijos;
 * pajamos – COMPLETED ir NO_SHOW rezervacijų sumų suma. Darbuotojas mato tik savo restoraną.
 * `date` – `2026-11-21`; neteisinga data – `null`.
 */
export async function dailySummary(user: User, date: string, now = new Date()): Promise<DailySummary | null> {
  const restaurant = await getOwnRestaurant(user);
  const range = localDateRange(date);
  if (!range) return null;
  await refreshStates(now);
  const offers = await prisma.offer.findMany({
    where: dayOffersWhere(restaurant.id, range),
    include: { reservations: { where: { status: { in: RESTAURANT_VISIBLE_STATUSES } }, orderBy: { id: "asc" } } },
    orderBy: [{ pickupStart: "asc" }, { id: "asc" }],
  });
  const totals = { sold: 0, pickedUp: 0, noShow: 0, cancelled: 0, revenue: 0 };
  const reservations: DailySummary["reservations"] = [];
  const offerRows = offers.map((o) => {
    const row = { id: o.id, title: o.title, quantity: o.quantity, sold: 0, pickedUp: 0, noShow: 0, revenue: 0 };
    for (const r of o.reservations) {
      const cents = Math.round(Number(r.amount) * 100);
      if (r.status !== "CANCELLED") row.sold += r.quantity;
      if (r.status === "COMPLETED") row.pickedUp += r.quantity;
      if (r.status === "NO_SHOW") row.noShow += r.quantity;
      if (r.status === "CANCELLED") totals.cancelled += r.quantity;
      if (r.status === "COMPLETED" || r.status === "NO_SHOW") row.revenue += cents;
      reservations.push({
        id: r.id,
        code: r.pickupCode,
        offerTitle: o.title,
        quantity: r.quantity,
        amount: Number(r.amount),
        status: r.status,
      });
    }
    totals.sold += row.sold;
    totals.pickedUp += row.pickedUp;
    totals.noShow += row.noShow;
    totals.revenue += row.revenue;
    return { ...row, revenue: row.revenue / 100 };
  });
  return { totals: { ...totals, revenue: totals.revenue / 100 }, offers: offerRows, reservations };
}
