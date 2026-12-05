import { Prisma, type Offer, type OfferStatus, type ReservationStatus, type User } from "@prisma/client";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { formatPrice, localDayRange } from "@/lib/format";
import { boundingBox } from "@/lib/geo";
import { offerReasonSchema, offerSchema, serializeAllergens, type SearchParams } from "@/lib/validation/offers";
import { serverT } from "@/lib/i18n-server";
import { audit } from "@/server/admin/audit";
import { deliverEmails, notify, notifyNewOffer } from "@/server/notifications/service";
import { cancelPaymentIntentSafely, processRefund } from "@/server/payments/service";
import { cancelPaidReservation, failPendingReservation } from "@/server/reservations/internal";
import { expireReservations } from "@/server/reservations/service";
import { DomainError } from "@/server/errors";
import { getGeocoder } from "@/server/restaurants/geocoder";
import { canPublish, getOwnRestaurant } from "@/server/restaurants/service";
import { parse } from "@/server/validation";
import { getImageStorage } from "./storage";

type Tx = Prisma.TransactionClient;

/** Rezervacijos, kurios užima pasiūlymo kiekį (R16, R18). */
export const HOLDING_STATUSES: ReservationStatus[] = ["PENDING_PAYMENT", "PAID", "COMPLETED", "NO_SHOW"];
/** Būsenos, kuriose pasiūlymą galima redaguoti ir atšaukti (R16, R17). */
export const EDITABLE_STATUSES: OfferStatus[] = ["ACTIVE", "SOLD_OUT"];

// ---------- pagalbinės ----------

/** Užrakina pasiūlymo eilutę transakcijos pabaigai (DB5) – kartu su rezervavimu (5 etapas). */
async function lockOffer(tx: Tx, offerId: number): Promise<Offer | null> {
  const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "pasiūlymas" WHERE id = ${offerId} FOR UPDATE`;
  if (rows.length === 0) return null;
  return tx.offer.findUnique({ where: { id: offerId } });
}

async function reservedQuantity(tx: Tx | typeof prisma, offerId: number): Promise<number> {
  const r = await tx.reservation.aggregate({
    where: { offerId, status: { in: HOLDING_STATUSES } },
    _sum: { quantity: true },
  });
  return r._sum.quantity ?? 0;
}

/** Nuotrauka turi būti įkelta į mūsų saugyklą šio restorano kataloge. */
function checkPhotoUrl(url: string, restaurantId: number): string | null {
  if (!url) return null;
  if (!getImageStorage().owns(url) || !url.includes(`/restoranai/${restaurantId}/`)) {
    throw DomainError.field("photoUrl", "offers.photoInvalid");
  }
  return url;
}

async function getOwnOfferForUpdate(tx: Tx, user: User, offerId: number) {
  const restaurant = await getOwnRestaurant(user, tx);
  const offer = await lockOffer(tx, offerId);
  // SR3: svetimas pasiūlymas – kaip neegzistuojantis
  if (!offer || offer.restaurantId !== restaurant.id) throw new DomainError("offers.notFound");
  return { restaurant, offer };
}

// ---------- R18 būsenos ----------

/** R18: pasibaigus atsiėmimo laikui pasiūlymas uždaromas. Kviečiama prieš sąrašus (7 etape – ir kas minutę). */
export async function closeExpiredOffers(now = new Date()): Promise<number> {
  const r = await prisma.offer.updateMany({
    where: { status: { in: EDITABLE_STATUSES }, pickupEnd: { lte: now } },
    data: { status: "CLOSED", statusChangedAt: now },
  });
  return r.count;
}

// ---------- R15 skelbimas ----------

export async function createOffer(user: User, input: unknown, now = new Date()): Promise<Offer> {
  const restaurant = await getOwnRestaurant(user);
  if (!canPublish(restaurant)) throw new DomainError("offers.cannotPublish");
  const data = parse(offerSchema(now), input);
  const photoUrl = checkPhotoUrl(data.photoUrl, restaurant.id);

  return prisma.$transaction(async (tx) => {
    const offer = await tx.offer.create({
      data: {
        restaurantId: restaurant.id,
        title: data.title,
        description: data.description,
        photoUrl,
        allergens: serializeAllergens(data.allergens),
        quantity: data.quantity,
        remainingQuantity: data.quantity,
        originalPrice: data.originalPrice,
        discountPrice: data.discountPrice,
        pickupStart: data.pickupStart,
        pickupEnd: data.pickupEnd,
        status: "ACTIVE",
        statusChangedAt: now,
      },
    });
    await audit({ userId: user.id, action: "pasiūlymas_paskelbtas", entityType: "pasiūlymas", entityId: offer.id }, tx);
    await notifyNewOffer(offer, restaurant, tx);
    return offer;
  });
}

// ---------- R16 redagavimas ----------

/**
 * R16: redaguoti galima, kol ACTIVE arba SOLD_OUT. Jei kiekis jau rezervuotas, kainų ir atsiėmimo laiko
 * keisti negalima, o kiekis negali būti mažesnis už rezervuotą. Likutis = kiekis − rezervuota.
 */
export async function updateOffer(user: User, offerId: number, input: unknown, now = new Date()): Promise<Offer> {
  return prisma.$transaction(async (tx) => {
    const { restaurant, offer } = await getOwnOfferForUpdate(tx, user, offerId);
    if (!EDITABLE_STATUSES.includes(offer.status) || offer.pickupEnd <= now) {
      throw new DomainError("offers.notEditable");
    }
    const data = parse(offerSchema(now), input);
    const photoUrl = data.photoUrl === offer.photoUrl ? offer.photoUrl : checkPhotoUrl(data.photoUrl, restaurant.id);
    const reserved = await reservedQuantity(tx, offer.id);

    if (reserved > 0) {
      const locked: Record<string, string> = {};
      if (data.originalPrice !== Number(offer.originalPrice)) locked.originalPrice = "offers.lockedReserved";
      if (data.discountPrice !== Number(offer.discountPrice)) locked.discountPrice = "offers.lockedReserved";
      if (data.pickupStart.getTime() !== offer.pickupStart.getTime()) locked.pickupStart = "offers.lockedReserved";
      if (data.pickupEnd.getTime() !== offer.pickupEnd.getTime()) locked.pickupEnd = "offers.lockedReserved";
      if (Object.keys(locked).length > 0) throw new DomainError("offers.lockedReserved", locked);
    }
    if (data.quantity < reserved) {
      throw new DomainError("errors.validation", { quantity: "offers.quantityBelowReserved" });
    }

    const remaining = data.quantity - reserved;
    const status: OfferStatus = remaining === 0 ? "SOLD_OUT" : "ACTIVE";
    const updated = await tx.offer.update({
      where: { id: offer.id },
      data: {
        title: data.title,
        description: data.description,
        photoUrl,
        allergens: serializeAllergens(data.allergens),
        quantity: data.quantity,
        remainingQuantity: remaining,
        originalPrice: data.originalPrice,
        discountPrice: data.discountPrice,
        pickupStart: data.pickupStart,
        pickupEnd: data.pickupEnd,
        status,
        ...(status !== offer.status ? { statusChangedAt: now } : {}),
      },
    });
    await audit(
      {
        userId: user.id,
        action: "pasiūlymas_redaguotas",
        entityType: "pasiūlymas",
        entityId: offer.id,
        data: { kiekis: data.quantity, rezervuota: reserved },
      },
      tx,
    );
    return updated;
  });
}

// ---------- R17 atšaukimas ----------

export type CancelImpact = { paid: number; pendingPayment: number };

/** Pasekmės, rodomos patvirtinimo lange (PN5): kiek rezervacijų bus atšaukta kiekvienam pasiūlymui. */
export async function cancelImpacts(offerIds: number[]): Promise<Map<number, CancelImpact>> {
  const groups = await prisma.reservation.groupBy({
    by: ["offerId", "status"],
    where: { offerId: { in: offerIds }, status: { in: ["PAID", "PENDING_PAYMENT"] } },
    _count: true,
  });
  const map = new Map<number, CancelImpact>(offerIds.map((id) => [id, { paid: 0, pendingPayment: 0 }]));
  for (const g of groups) {
    const impact = map.get(g.offerId)!;
    if (g.status === "PAID") impact.paid = g._count;
    else impact.pendingPayment = g._count;
  }
  return map;
}

type CloseResult = { notificationIds: number[]; refundPaymentIds: number[]; paymentIntentIds: string[] };

/**
 * R17: atšaukto ar pašalinto pasiūlymo rezervacijos. PAID → CANCELLED su grąžinimu, PENDING_PAYMENT → FAILED
 * (PaymentIntent atšaukiamas). Informuojami klientai. Kviečiama transakcijos viduje, išoriniai veiksmai – `afterClose`.
 */
export async function closeOfferReservations(
  tx: Tx,
  offer: Offer & { restaurant: { name: string } },
  type: "OFFER_CANCELLED" | "OFFER_REMOVED",
  reason: string,
  now: Date,
  userId: number,
): Promise<CloseResult> {
  const result: CloseResult = { notificationIds: [], refundPaymentIds: [], paymentIntentIds: [] };
  const reservations = await tx.reservation.findMany({
    where: { offerId: offer.id, status: { in: ["PAID", "PENDING_PAYMENT"] } },
    include: { payment: { select: { providerOperationId: true } } },
  });
  const t = serverT();
  const prefix = type === "OFFER_CANCELLED" ? "offerCancelled" : "offerRemoved";
  for (const r of reservations) {
    const options = { returnQuantity: false, userId };
    let paid = false;
    if (r.status === "PAID") {
      const paymentId = await cancelPaidReservation(tx, r, reason, now, options);
      if (paymentId === null) continue;
      result.refundPaymentIds.push(paymentId);
      paid = true;
    } else {
      if (!(await failPendingReservation(tx, r, reason, now, options))) continue;
      if (r.payment) result.paymentIntentIds.push(r.payment.providerOperationId);
    }
    const params = {
      title: offer.title,
      restaurant: offer.restaurant.name,
      reason,
      amount: formatPrice(Number(r.amount), getConfig().APP_CURRENCY),
    };
    result.notificationIds.push(
      await notify(
        {
          recipientId: r.clientId,
          type,
          text: paid ? t(`notifications.text.${prefix}Paid`, params) : t(`notifications.text.${prefix}Pending`, params),
          link: "/rezervacijos",
          emailRequired: true,
        },
        tx,
      ),
    );
  }
  return result;
}

/** Po transakcijos: grąžinimai, PaymentIntent atšaukimas, laiškai. */
export async function afterClose(result: CloseResult, now = new Date()) {
  for (const id of result.paymentIntentIds) await cancelPaymentIntentSafely(id);
  for (const id of result.refundPaymentIds) await processRefund(id, now);
  await deliverEmails(result.notificationIds);
}

/**
 * R17: darbuotojas atšaukia pasiūlymą nurodęs priežastį. Būsena CANCELLED – galutinė;
 * rezervacijos atšaukiamos, pinigai grąžinami, klientai informuojami.
 */
export async function cancelOffer(user: User, offerId: number, input: unknown, now = new Date()): Promise<Offer> {
  const { reason } = parse(offerReasonSchema, input);
  const { updated, result } = await prisma.$transaction(async (tx) => {
    const { offer, restaurant } = await getOwnOfferForUpdate(tx, user, offerId);
    if (!EDITABLE_STATUSES.includes(offer.status)) throw new DomainError("offers.notCancellable");
    const updated = await tx.offer.update({
      where: { id: offer.id },
      data: { status: "CANCELLED", reason, statusChangedAt: now },
    });
    const result = await closeOfferReservations(tx, { ...offer, restaurant }, "OFFER_CANCELLED", reason, now, user.id);
    await audit(
      {
        userId: user.id,
        action: "pasiūlymas_atšauktas",
        entityType: "pasiūlymas",
        entityId: offer.id,
        data: { reason, grąžinimai: result.refundPaymentIds.length },
      },
      tx,
    );
    return { updated, result };
  });
  await afterClose(result, now);
  return updated;
}

// ---------- R17 administratoriaus pašalinimas (wf10) ----------

/**
 * R17: administratorius pašalina pasiūlymą nurodęs priežastį. Būsena REMOVED – galutinė; rezervacijos
 * atšaukiamos kaip atšaukiant pasiūlymą, informuojami klientai ir restoranas (SR10 – veiksmas žurnale).
 */
export async function removeOffer(admin: User, offerId: number, input: unknown, now = new Date()): Promise<Offer> {
  if (admin.role !== "ADMIN") throw new DomainError("errors.forbidden");
  const { reason } = parse(offerReasonSchema, input);
  const { updated, result } = await prisma.$transaction(async (tx) => {
    const locked = await lockOffer(tx, offerId);
    if (!locked) throw new DomainError("offers.notFound");
    if (!EDITABLE_STATUSES.includes(locked.status)) throw new DomainError("offers.notRemovable");
    const offer = await tx.offer.findUniqueOrThrow({
      where: { id: offerId },
      include: { restaurant: { select: { name: true, account: { select: { id: true } } } } },
    });
    const updated = await tx.offer.update({
      where: { id: offer.id },
      data: { status: "REMOVED", reason, statusChangedAt: now },
    });
    const result = await closeOfferReservations(tx, offer, "OFFER_REMOVED", reason, now, admin.id);
    if (offer.restaurant.account) {
      result.notificationIds.push(
        await notify(
          {
            recipientId: offer.restaurant.account.id,
            type: "OFFER_REMOVED",
            text: serverT()("notifications.text.offerRemovedRestaurant", {
              title: offer.title,
              reason,
              count: result.refundPaymentIds.length,
            }),
            link: "/restoranas/pasiulymai",
            emailRequired: true,
          },
          tx,
        ),
      );
    }
    await audit(
      {
        userId: admin.id,
        action: "pasiūlymas_pašalintas",
        entityType: "pasiūlymas",
        entityId: offer.id,
        data: { reason, grąžinimai: result.refundPaymentIds.length },
      },
      tx,
    );
    return { updated, result };
  });
  await afterClose(result, now);
  return updated;
}

/** wf10: administratoriaus pasiūlymų paieška pagal pavadinimą ar restoraną (naujausi viršuje). */
export async function listOffersForAdmin(admin: User, query = "", now = new Date(), take = 100) {
  if (admin.role !== "ADMIN") throw new DomainError("errors.forbidden");
  await expireReservations(now);
  await closeExpiredOffers(now);
  const q = query.trim();
  const offers = await prisma.offer.findMany({
    where: q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { restaurant: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {},
    include: { restaurant: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
  const impacts = await cancelImpacts(offers.filter((o) => EDITABLE_STATUSES.includes(o.status)).map((o) => o.id));
  return offers.map((o) => ({ ...o, impact: impacts.get(o.id) ?? null }));
}

// ---------- darbuotojo sąrašas (wf5) ----------

export async function listOwnOffers(user: User, status?: OfferStatus, now = new Date()) {
  const restaurant = await getOwnRestaurant(user);
  await expireReservations(now);
  await closeExpiredOffers(now);
  const offers = await prisma.offer.findMany({
    where: { restaurantId: restaurant.id, ...(status ? { status } : {}) },
    orderBy: [{ pickupStart: "desc" }, { id: "desc" }],
    include: { _count: { select: { reservations: { where: { status: { in: HOLDING_STATUSES } } } } } },
  });
  return offers.map(({ _count, ...o }) => ({ ...o, reservationCount: _count.reservations }));
}

/** Redagavimo formai: pasiūlymas ir rezervuotas kiekis. */
export async function getOwnOffer(user: User, offerId: number, now = new Date()) {
  const restaurant = await getOwnRestaurant(user);
  await closeExpiredOffers(now);
  const offer = await prisma.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.restaurantId !== restaurant.id) return null;
  return { offer, restaurant, reserved: await reservedQuantity(prisma, offer.id) };
}

// ---------- R19 paieška ----------

export type SearchResultItem = {
  id: number;
  title: string;
  photoUrl: string | null;
  remainingQuantity: number;
  originalPrice: number;
  discountPrice: number;
  pickupStart: Date;
  pickupEnd: Date;
  restaurantName: string;
  lat: number;
  lng: number;
  distanceKm: number;
};

export type SearchResult = {
  center: { lat: number; lng: number };
  /** Iš kur paimta vieta: naršyklės, įvesto adreso ar numatytoji. */
  source: "coords" | "address" | "default";
  addressNotFound: boolean;
  items: SearchResultItem[];
};

export const SEARCH_LIMIT = 100;

/** Paieškos centras: koordinatės, geokoduotas adresas arba numatytoji vieta. */
async function resolveCenter(params: SearchParams) {
  if (params.lat !== undefined && params.lng !== undefined) {
    return { center: { lat: params.lat, lng: params.lng }, source: "coords" as const, addressNotFound: false };
  }
  const c = getConfig();
  const fallback = { lat: c.APP_DEFAULT_LAT, lng: c.APP_DEFAULT_LNG };
  if (params.address) {
    try {
      const coords = await getGeocoder().geocode(params.address);
      if (coords) return { center: coords, source: "address" as const, addressNotFound: false };
    } catch {
      // PT5: geokodavimo paslaugai neveikiant ieškoma aplink numatytąją vietą
    }
    return { center: fallback, source: "default" as const, addressNotFound: true };
  }
  return { center: fallback, source: "default" as const, addressNotFound: false };
}

/**
 * R19: aktyvūs pasiūlymai su likučiu, patvirtintų restoranų, spindulyje; rikiuojama pagal atstumą.
 * Atstumas – Haversino formulė SQL užklausoje, prieš tai atrenkama pagal stačiakampį (indeksas `[lat, lng]`).
 */
export async function searchOffers(params: SearchParams, now = new Date()): Promise<SearchResult> {
  await expireReservations(now);
  await closeExpiredOffers(now);
  const { center, source, addressNotFound } = await resolveCenter(params);
  const box = boundingBox(center, params.radius);

  const conditions: Prisma.Sql[] = [
    Prisma.sql`p."būsena" = 'aktyvus'`,
    Prisma.sql`p."likęs_kiekis" > 0`,
    Prisma.sql`p."atsiėmimo_pabaiga" > ${now}`,
    Prisma.sql`r."reg_būsena" = 'patvirtintas'`,
    Prisma.sql`r."platuma" BETWEEN ${box.minLat} AND ${box.maxLat}`,
    Prisma.sql`r."ilguma" BETWEEN ${box.minLng} AND ${box.maxLng}`,
  ];
  if (params.maxPrice !== undefined) conditions.push(Prisma.sql`p."nuolaidos_kaina" <= ${params.maxPrice}`);
  if (params.pickup !== "any") {
    // Atsiėmimo laikas persidengia su šiandiena / rytdiena (vietiniu laiku)
    const [start, end] = localDayRange(now, params.pickup === "today" ? 0 : 1, getConfig().APP_TIMEZONE);
    conditions.push(Prisma.sql`p."atsiėmimo_pradžia" < ${end} AND p."atsiėmimo_pabaiga" > ${start}`);
  }

  const rows = await prisma.$queryRaw<
    (Omit<SearchResultItem, "originalPrice" | "discountPrice" | "lat" | "lng" | "distanceKm"> & {
      originalPrice: Prisma.Decimal;
      discountPrice: Prisma.Decimal;
      lat: Prisma.Decimal;
      lng: Prisma.Decimal;
      distanceKm: number;
    })[]
  >`
    SELECT * FROM (
      SELECT
        p.id,
        p."pavadinimas" AS "title",
        p."nuotraukos_url" AS "photoUrl",
        p."likęs_kiekis" AS "remainingQuantity",
        p."pradinė_kaina" AS "originalPrice",
        p."nuolaidos_kaina" AS "discountPrice",
        p."atsiėmimo_pradžia" AS "pickupStart",
        p."atsiėmimo_pabaiga" AS "pickupEnd",
        r."pavadinimas" AS "restaurantName",
        r."platuma" AS "lat",
        r."ilguma" AS "lng",
        2 * 6371 * asin(sqrt(
          power(sin(radians((r."platuma"::float8 - ${center.lat}::float8) / 2)), 2) +
          cos(radians(${center.lat}::float8)) * cos(radians(r."platuma"::float8)) *
          power(sin(radians((r."ilguma"::float8 - ${center.lng}::float8) / 2)), 2)
        )) AS "distanceKm"
      FROM "pasiūlymas" p
      JOIN "restoranas" r ON r.id = p."restorano_id"
      WHERE ${Prisma.join(conditions, " AND ")}
    ) t
    WHERE t."distanceKm" <= ${params.radius}::float8
    ORDER BY t."distanceKm", t."pickupStart", t.id
    LIMIT ${SEARCH_LIMIT}
  `;

  return {
    center,
    source,
    addressNotFound,
    items: rows.map((r) => ({
      ...r,
      originalPrice: Number(r.originalPrice),
      discountPrice: Number(r.discountPrice),
      lat: Number(r.lat),
      lng: Number(r.lng),
      distanceKm: Number(r.distanceKm),
    })),
  };
}

// ---------- pasiūlymo langas (wfk3) ----------

/** Viešas pasiūlymo langas. Nepatvirtintų restoranų ir pašalinti pasiūlymai nerodomi. */
export async function getPublicOffer(offerId: number, now = new Date()) {
  await expireReservations(now);
  await closeExpiredOffers(now);
  const offer = await prisma.offer.findUnique({
    where: { id: offerId },
    include: { restaurant: { select: { id: true, name: true, address: true, lat: true, lng: true, status: true } } },
  });
  if (!offer || offer.status === "REMOVED" || offer.restaurant.status !== "APPROVED") return null;
  return offer;
}

/** Ar pasiūlymą šiuo metu galima rezervuoti (R20 detalės – 5 etape). */
export function isReservable(offer: Pick<Offer, "status" | "remainingQuantity" | "pickupEnd">, now = new Date()) {
  return offer.status === "ACTIVE" && offer.remainingQuantity > 0 && offer.pickupEnd > now;
}
