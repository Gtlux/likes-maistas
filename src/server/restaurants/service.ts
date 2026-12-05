import type { Prisma, Restaurant, RestaurantStatus, User } from "@prisma/client";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { serverT } from "@/lib/i18n-server";
import { rejectSchema, restaurantDetailsSchema, restaurantRegistrationSchema } from "@/lib/validation/restaurants";
import { audit } from "@/server/admin/audit";
import { DomainError } from "@/server/errors";
import { deliverEmails, notify, notifyAdmins } from "@/server/notifications/service";
import { getPayoutAccounts } from "@/server/payments/payout-accounts";
import { parse } from "@/server/validation";
import { hashPassword } from "@/server/users/password";
import { sendVerificationEmail } from "@/server/users/service";
import { getGeocoder, type Coordinates } from "./geocoder";

async function geocodeOrFail(address: string): Promise<Coordinates> {
  let coords: Coordinates | null;
  try {
    coords = await getGeocoder().geocode(address);
  } catch {
    throw new DomainError("errors.geocoderUnavailable");
  }
  if (!coords) throw DomainError.field("address", "validation.addressNotFound");
  return coords;
}

// ---------- R9–R10 registracija ----------

/**
 * R9: restorano registracija. Sukuriamas restoranas PENDING ir paskyra UNVERIFIED su patvirtinimo laišku.
 * R10: jei tuo pačiu el. paštu registruotas restoranas yra REJECTED, seni įrašai ištrinami
 * (atmestas restoranas neturi pasiūlymų, rezervacijų ir mokėjimų), o sprendimas lieka žurnale.
 */
export async function registerRestaurant(input: unknown, now = new Date()) {
  const data = parse(restaurantRegistrationSchema, input);
  const coords = await geocodeOrFail(data.address);
  const passwordHash = await hashPassword(data.password);

  const user = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email: data.email }, include: { restaurant: true } });
    if (existing) {
      const old = existing.restaurant;
      if (existing.role !== "RESTAURANT" || !old || old.status !== "REJECTED") {
        throw DomainError.field("email", "validation.emailTaken");
      }
      await audit(
        {
          action: "pakartotinė_registracija",
          entityType: "restoranas",
          entityId: old.id,
          data: {
            ankstesnisRestoranas: old.name,
            įmonėsKodas: old.companyCode,
            atmetimoPriežastis: old.rejectionReason,
            ankstesnėPaskyra: existing.id,
          },
        },
        tx,
      );
      await tx.user.delete({ where: { id: existing.id } });
      await tx.restaurant.delete({ where: { id: old.id } });
    }

    const restaurant = await tx.restaurant.create({
      data: {
        name: data.name,
        companyCode: data.companyCode,
        type: data.type,
        address: data.address,
        lat: coords.lat,
        lng: coords.lng,
        phone: data.phone,
        vmvtNumber: data.vmvtNumber,
        status: "PENDING",
      },
    });
    const u = await tx.user.create({
      data: {
        name: data.accountName,
        email: data.email,
        passwordHash,
        role: "RESTAURANT",
        status: "UNVERIFIED",
        restaurantId: restaurant.id,
        consentAt: now,
      },
    });
    await audit(
      { userId: u.id, action: "restorano_registracija", entityType: "restoranas", entityId: restaurant.id },
      tx,
    );
    return u;
  });

  await sendVerificationEmail(user, now);
  return user;
}

/**
 * R9: administratorius registraciją mato ir gauna pranešimą tik tada, kai el. paštas patvirtintas.
 * Kviečiama patvirtinus restorano paskyros el. paštą.
 */
export async function onRestaurantAccountVerified(user: User) {
  if (user.role !== "RESTAURANT" || !user.restaurantId) return;
  const restaurant = await prisma.restaurant.findUnique({ where: { id: user.restaurantId } });
  if (!restaurant || restaurant.status !== "PENDING") return;
  const t = serverT();
  const ids = await notifyAdmins({
    type: "NEW_RESTAURANT_REGISTRATION",
    text: t("notifications.text.newRestaurant", { name: restaurant.name }),
    link: `/admin/restoranai?id=${restaurant.id}`,
    emailRequired: true,
  });
  await deliverEmails(ids);
}

// ---------- R11 administratoriaus sprendimas ----------

/** Registracijos, kurias mato administratorius: tik su patvirtintu paskyros el. paštu (R9). */
export async function listRegistrations(status: RestaurantStatus) {
  return prisma.restaurant.findMany({
    where: { status, account: { status: { not: "UNVERIFIED" } } },
    include: { account: { select: { email: true, name: true } } },
    orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
  });
}

export async function countPendingRegistrations() {
  return prisma.restaurant.count({ where: { status: "PENDING", account: { status: { not: "UNVERIFIED" } } } });
}

export async function getRegistration(id: number) {
  return prisma.restaurant.findFirst({
    where: { id, account: { status: { not: "UNVERIFIED" } } },
    include: { account: { select: { email: true, name: true } } },
  });
}

async function decide(adminId: number, restaurantId: number, approve: boolean, reason?: string) {
  const t = serverT();
  const ids = await prisma.$transaction(async (tx) => {
    const restaurant = await tx.restaurant.findFirst({
      where: { id: restaurantId, account: { status: { not: "UNVERIFIED" } } },
      include: { account: true },
    });
    if (!restaurant?.account) throw new DomainError("errors.notFound");
    // Sąlyga WHERE būsena = PENDING apsaugo nuo dviejų vienalaikių sprendimų.
    const updated = await tx.restaurant.updateMany({
      where: { id: restaurantId, status: "PENDING" },
      data: approve ? { status: "APPROVED", rejectionReason: null } : { status: "REJECTED", rejectionReason: reason },
    });
    if (updated.count === 0) throw new DomainError("errors.alreadyDecided");
    await audit(
      {
        userId: adminId,
        action: approve ? "restoranas_patvirtintas" : "restoranas_atmestas",
        entityType: "restoranas",
        entityId: restaurantId,
        data: approve ? undefined : { priežastis: reason ?? "" },
      },
      tx,
    );
    const id = await notify(
      {
        recipientId: restaurant.account.id,
        type: approve ? "REGISTRATION_APPROVED" : "REGISTRATION_REJECTED",
        text: approve
          ? t("notifications.text.registrationApproved", { name: restaurant.name })
          : t("notifications.text.registrationRejected", { name: restaurant.name, reason: reason ?? "" }),
        link: approve ? "/restoranas/duomenys" : "/registracija/restoranas",
        emailRequired: true,
      },
      tx,
    );
    return [id];
  });
  await deliverEmails(ids);
}

export async function approveRestaurant(adminId: number, restaurantId: number) {
  await decide(adminId, restaurantId, true);
}

export async function rejectRestaurant(adminId: number, restaurantId: number, input: unknown) {
  const { reason } = parse(rejectSchema, input);
  await decide(adminId, restaurantId, false, reason);
}

// ---------- R12–R13 restorano duomenys ----------

/** Restoranas, kurį valdo paskyra (SR3: darbuotojas mato tik savo restoraną). */
/**
 * Transakcijos viduje būtina perduoti `db = tx`: su `connection_limit=1` (Supabase pooler) užklausa per
 * `prisma` lauktų vienintelio transakcijos užimto ryšio, kol transakcija baigtųsi pagal laiką (S122).
 */
export async function getOwnRestaurant(
  user: Pick<User, "role" | "restaurantId">,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<Restaurant> {
  if (user.role !== "RESTAURANT" || !user.restaurantId) throw new DomainError("errors.forbidden");
  return db.restaurant.findUniqueOrThrow({ where: { id: user.restaurantId } });
}

function requireApproved(r: Restaurant) {
  if (r.status !== "APPROVED") throw new DomainError("errors.restaurantNotApproved");
}

/** R12: keičiami adresas, telefonas, aprašymas, darbo ir priminimo laikas. Pakeitus adresą – nauja vieta. */
export async function updateRestaurantDetails(user: User, input: unknown) {
  const restaurant = await getOwnRestaurant(user);
  requireApproved(restaurant);
  const data = parse(restaurantDetailsSchema, input);
  const coords = data.address !== restaurant.address ? await geocodeOrFail(data.address) : null;
  const updated = await prisma.restaurant.update({
    where: { id: restaurant.id },
    data: {
      address: data.address,
      phone: data.phone,
      description: data.description || null,
      openingHours: data.openingHours || null,
      reminderTime: data.reminderTime || null,
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
    },
  });
  await audit({
    userId: user.id,
    action: "restorano_duomenys_pakeisti",
    entityType: "restoranas",
    entityId: restaurant.id,
    data: { adresasPakeistas: !!coords },
  });
  return updated;
}

/** R13: sukuria Stripe Connect Express paskyrą ir grąžina onboarding nuorodą. */
export async function startPayoutOnboarding(user: User): Promise<string> {
  const restaurant = await getOwnRestaurant(user);
  requireApproved(restaurant);
  const c = getConfig();
  const accounts = getPayoutAccounts();
  const accountId = await accounts.createAccount({
    restaurantId: restaurant.id,
    email: user.email,
    country: c.APP_COUNTRY,
  });
  const returnUrl = `${c.APP_URL}/restoranas/duomenys/stripe?account=${encodeURIComponent(accountId)}`;
  const refreshUrl = `${c.APP_URL}/restoranas/duomenys?stripe=pakartoti`;
  return accounts.onboardingLink(accountId, returnUrl, refreshUrl);
}

export type OnboardingResult = "linked" | "incomplete" | "invalid";

/**
 * R13: grįžus iš Stripe įrašomas `payoutAccountId`. Paskyra turi būti sukurta šiam restoranui
 * (Stripe metaduomenys), kad nebūtų galima prijungti svetimos sąskaitos.
 */
export async function completePayoutOnboarding(user: User, accountId: string): Promise<OnboardingResult> {
  const restaurant = await getOwnRestaurant(user);
  requireApproved(restaurant);
  const info = await getPayoutAccounts().getAccount(accountId);
  if (!info || info.restaurantId !== restaurant.id) return "invalid";
  if (!info.detailsSubmitted) return "incomplete";
  await prisma.restaurant.update({ where: { id: restaurant.id }, data: { payoutAccountId: info.id } });
  await audit({
    userId: user.id,
    action: "išmokų_sąskaita_susieta",
    entityType: "restoranas",
    entityId: restaurant.id,
    data: { sąskaita: info.id },
  });
  return "linked";
}

/** R15: skelbti gali tik patvirtintas restoranas su išmokų sąskaita. */
export function canPublish(r: Pick<Restaurant, "status" | "payoutAccountId">): boolean {
  return r.status === "APPROVED" && !!r.payoutAccountId;
}

// ---------- R14 neaktyvumas ----------

/** 12 mėnesių atgal nuo `now`. */
export function monthsAgo(now: Date, months: number): Date {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
}

/**
 * R14 (R34 8 žingsnis): APPROVED restoranas, kuris 12 mėn. neskelbė pasiūlymų, neturėjo rezervacijų ir
 * kurio paskyra nesijungė, tampa INACTIVE ir gauna pranešimą su laišku. Prisijungus – vėl APPROVED (R2).
 * Grąžina pažymėtų restoranų skaičių.
 */
export async function markInactiveRestaurants(now = new Date()): Promise<number> {
  const since = monthsAgo(now, 12);
  const candidates = await prisma.restaurant.findMany({
    where: {
      status: "APPROVED",
      createdAt: { lte: since },
      offers: {
        none: { OR: [{ createdAt: { gt: since } }, { reservations: { some: { createdAt: { gt: since } } } }] },
      },
      // Prisijungimas po grąžinimo į APPROVED laikomas veikla, kitaip restoranas vėl būtų iškart deaktyvuotas
      OR: [{ account: null }, { account: { is: { OR: [{ lastLoginAt: null }, { lastLoginAt: { lte: since } }] } } }],
    },
    select: { id: true, name: true, account: { select: { id: true } } },
    take: 200,
  });
  const notificationIds: number[] = [];
  let count = 0;
  for (const r of candidates) {
    const id = await prisma.$transaction(async (tx) => {
      const changed = await tx.restaurant.updateMany({
        where: { id: r.id, status: "APPROVED" },
        data: { status: "INACTIVE" },
      });
      if (changed.count === 0) return undefined;
      await audit({ action: "restoranas_neaktyvus", entityType: "restoranas", entityId: r.id, at: now }, tx);
      if (!r.account) return null;
      return notify(
        {
          recipientId: r.account.id,
          type: "RESTAURANT_DEACTIVATED",
          text: serverT()("notifications.text.restaurantDeactivated", { name: r.name }),
          emailRequired: true,
        },
        tx,
      );
    });
    if (id === undefined) continue;
    count++;
    if (id !== null) notificationIds.push(id);
  }
  await deliverEmails(notificationIds);
  return count;
}
