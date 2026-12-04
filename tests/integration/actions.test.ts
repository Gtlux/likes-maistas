/**
 * Serverio veiksmai (SR3): kiekvienas veiksmas tikrina rolę ir duomenų savininką, verslo klaidas
 * paverčia atsakymu formai. Auth.js sesija ir Next.js funkcijos (redirect, revalidatePath, headers) imituojamos.
 */
import { CredentialsSignin } from "next-auth";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import { resetDatabase } from "../helpers/db";
import { createOffer, createRestaurant, createUser, PASSWORD } from "../helpers/factories";

const session = vi.hoisted(() => ({ userId: null as number | null }));

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => (session.userId ? { user: { id: String(session.userId) } } : null)),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ "x-forwarded-for": "10.0.0.1, 10.0.0.2" })),
}));

const { signIn, signOut } = await import("@/auth");
const { clientIp, runAction } = await import("@/server/action");
const { DomainError } = await import("@/server/errors");
const { removeOfferAction, setUserBlockedAction } = await import("@/server/admin/actions");
const { markAllNotificationsReadAction, markNotificationReadAction, updateNotificationSettingsAction } =
  await import("@/server/notifications/actions");
const { cancelOfferAction, createOfferAction, updateOfferAction, uploadOfferPhotoAction } =
  await import("@/server/offers/actions");
const reservationActions = await import("@/server/reservations/actions");
const restaurantActions = await import("@/server/restaurants/actions");
const userActions = await import("@/server/users/actions");
const { getCurrentUser, requireUser } = await import("@/server/users/session");

function loginAs(user: { id: number } | null) {
  session.userId = user?.id ?? null;
}

async function redirectOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const m = e instanceof Error ? /^REDIRECT:(.*)$/.exec(e.message) : null;
    if (m) return m[1];
    throw e;
  }
  throw new Error("Nukreipimo nebuvo");
}

async function staffWithOffer() {
  const restaurant = await createRestaurant({ payoutAccountId: "acct_fake_1" });
  const staff = await createUser({ role: "RESTAURANT", restaurantId: restaurant.id });
  const offer = await createOffer(restaurant.id);
  return { restaurant, staff, offer };
}

beforeEach(async () => {
  await resetDatabase();
  loginAs(null);
  vi.mocked(signIn).mockReset();
  vi.mocked(signOut).mockReset();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("sesija (SR3)", () => {
  it("neprisijungęs nukreipiamas prisijungti", async () => {
    expect(await getCurrentUser()).toBeNull();
    expect(await redirectOf(requireUser("CLIENT"))).toBe("/prisijungti");
  });

  it("užblokuota paskyra laikoma neprisijungusia", async () => {
    const user = await createUser({ status: "BLOCKED" });
    loginAs(user);
    expect(await getCurrentUser()).toBeNull();
  });

  it("TS39 svetima rolė nukreipiama į savo pradžią", async () => {
    const client = await createUser();
    loginAs(client);
    expect(await redirectOf(requireUser("ADMIN"))).toBe("/");
    expect(await redirectOf(removeOfferAction(1, { reason: "Netinka" }))).toBe("/");
    expect(await redirectOf(reservationActions.confirmPickupAction(1))).toBe("/");
    const { staff } = await staffWithOffer();
    loginAs(staff);
    expect(await redirectOf(reservationActions.reserveAction(1, 1))).toBe("/restoranas/pasiulymai");
    expect(await redirectOf(restaurantActions.approveRestaurantAction(1))).toBe("/restoranas/pasiulymai");
  });
});

describe("runAction ir clientIp", () => {
  it("verslo klaida grąžinama formai, netikėta – žurnale", async () => {
    expect(await runAction("x", async () => Promise.reject(DomainError.field("email", "validation.email")))).toEqual({
      ok: false,
      error: "validation.email",
      fieldErrors: { email: "validation.email" },
    });
    expect(await runAction("bandymas", async () => Promise.reject(new Error("bum")))).toEqual({
      ok: false,
      error: "errors.unexpected",
    });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "sistemos_klaida" } });
    expect(log).toMatchObject({ entityId: "bandymas", data: { message: "bum" } });
  });

  it("IP imamas iš pirmo x-forwarded-for adreso", async () => {
    expect(await clientIp()).toBe("10.0.0.1");
  });
});

describe("paskyros veiksmai", () => {
  it("prisijungimas: klaidos prie laukų, neteisingi duomenys, nukreipimas pagal rolę", async () => {
    expect(await userActions.loginAction({ email: "blogas", password: "" })).toMatchObject({ ok: false });

    const err = new CredentialsSignin();
    err.code = "invalid";
    vi.mocked(signIn).mockRejectedValueOnce(err);
    expect(await userActions.loginAction({ email: "x@test.lt", password: "bet kas" })).toEqual({
      ok: false,
      error: "auth.errors.invalid",
    });

    const admin = await createUser({ role: "ADMIN" });
    expect(await redirectOf(userActions.loginAction({ email: admin.email, password: PASSWORD }))).toBe(
      "/admin/restoranai",
    );
    // `next` naudojamas tik savo rolės zonai
    expect(
      await redirectOf(userActions.loginAction({ email: admin.email, password: PASSWORD }, "/admin/vartotojai")),
    ).toBe("/admin/vartotojai");
    expect(await redirectOf(userActions.loginAction({ email: admin.email, password: PASSWORD }, "/rezervacijos"))).toBe(
      "/admin/restoranai",
    );
    const client = await createUser();
    expect(
      await redirectOf(userActions.loginAction({ email: client.email, password: PASSWORD }, "/rezervacijos")),
    ).toBe("/rezervacijos");
  });

  it("registracija, patvirtinimo laiškas, atkūrimas", async () => {
    const values = {
      name: "Ona",
      email: "ona@test.lt",
      phone: "+37061234567",
      password: PASSWORD,
      passwordConfirm: PASSWORD,
      consent: true,
    };
    expect(await userActions.registerClientAction(values)).toEqual({ ok: true });
    expect(await userActions.registerClientAction(values)).toMatchObject({ ok: false });
    expect(await userActions.resendVerificationAction({ email: "ona@test.lt" })).toMatchObject({ ok: true });
    expect(await userActions.requestPasswordResetAction({ email: "ona@test.lt" })).toMatchObject({ ok: true });
    expect(
      await userActions.resetPasswordAction({ token: "neteisingas", password: PASSWORD, passwordConfirm: PASSWORD }),
    ).toMatchObject({ ok: false });
  });

  it("paskyros keitimas ir ištrynimas su atsijungimu", async () => {
    const client = await createUser();
    loginAs(client);
    expect(
      await userActions.updateAccountAction({
        name: "Naujas",
        email: client.email,
        phone: "+37061234567",
        currentPassword: "",
        newPassword: "",
      }),
    ).toEqual({ ok: true, message: "account.saved" });
    expect(await userActions.deleteAccountAction({ password: "neteisingas" })).toMatchObject({ ok: false });
    expect(signOut).not.toHaveBeenCalled();
    expect(await userActions.deleteAccountAction({ password: PASSWORD })).toEqual({ ok: true });
    expect(signOut).toHaveBeenCalledWith({ redirectTo: "/" });
    await userActions.logoutAction();
    expect(signOut).toHaveBeenCalledTimes(2);
  });
});

describe("restorano ir pasiūlymų veiksmai", () => {
  it("TS39 darbuotojas negali keisti kito restorano pasiūlymo", async () => {
    const { offer } = await staffWithOffer();
    const other = await staffWithOffer();
    loginAs(other.staff);
    expect(await updateOfferAction(offer.id, { title: "Kita" })).toMatchObject({ ok: false });
    expect(await cancelOfferAction(offer.id, { reason: "Baigėsi" })).toMatchObject({ ok: false });
    expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe("ACTIVE");
  });

  it("pasiūlymo atšaukimas, netinkama forma ir nuotrauka", async () => {
    const { staff, offer } = await staffWithOffer();
    loginAs(staff);
    expect(await createOfferAction({})).toMatchObject({ ok: false });
    expect(await uploadOfferPhotoAction(new FormData())).toMatchObject({ ok: false });
    expect(await cancelOfferAction(offer.id, { reason: "Baigėsi produktai" })).toEqual({
      ok: true,
      message: "offers.cancelled",
    });
    expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe("CANCELLED");
  });

  it("restorano duomenys ir išmokų sąskaita", async () => {
    const { staff } = await staffWithOffer();
    loginAs(staff);
    expect(await restaurantActions.updateRestaurantDetailsAction({})).toMatchObject({ ok: false });
    // Sąskaita jau susieta – nukreipiama į netikrą Stripe puslapį arba grąžinama klaida
    const result = await restaurantActions.startPayoutOnboardingAction().catch((e: Error) => e.message);
    expect(typeof result === "string" ? result.startsWith("REDIRECT:") : result.ok === false).toBe(true);
  });

  it("restorano registracija ir administratoriaus patvirtinimas / atmetimas", async () => {
    expect(await restaurantActions.registerRestaurantAction({})).toMatchObject({ ok: false });
    const admin = await createUser({ role: "ADMIN" });
    const pending = await createRestaurant({ status: "PENDING" });
    await createUser({ role: "RESTAURANT", restaurantId: pending.id });
    const pending2 = await createRestaurant({ status: "PENDING" });
    await createUser({ role: "RESTAURANT", restaurantId: pending2.id });
    loginAs(admin);
    expect(await restaurantActions.approveRestaurantAction(pending.id)).toEqual({
      ok: true,
      message: "adminRestaurants.approved",
    });
    expect(await restaurantActions.rejectRestaurantAction(pending2.id, { reason: "Trūksta VMVT" })).toEqual({
      ok: true,
      message: "adminRestaurants.rejected",
    });
    expect(await restaurantActions.rejectRestaurantAction(pending2.id, { reason: "" })).toMatchObject({ ok: false });
  });
});

describe("rezervacijų veiksmai", () => {
  it("rezervavimas nukreipia į apmokėjimą; būsena ir atšaukimas – tik savo", async () => {
    const { offer } = await staffWithOffer();
    const client = await createUser();
    loginAs(client);
    const target = await redirectOf(reservationActions.reserveAction(offer.id, 2));
    const id = Number(/^\/rezervacijos\/(\d+)\/apmoketi$/.exec(target)?.[1]);
    expect(id).toBeGreaterThan(0);
    expect(await reservationActions.reservationStatusAction(id)).toBe("PENDING_PAYMENT");
    expect(await reservationActions.reserveAction(offer.id, 999)).toMatchObject({ ok: false });

    const stranger = await createUser();
    loginAs(stranger);
    expect(await reservationActions.reservationStatusAction(id)).toBeNull();
    expect(await reservationActions.cancelPendingReservationAction(id)).toMatchObject({ ok: false });
    expect(await reservationActions.cancelReservationAction(id)).toMatchObject({ ok: false });

    loginAs(client);
    expect(await reservationActions.cancelPendingReservationAction(id)).toEqual({
      ok: true,
      message: "reservations.paymentCancelled",
    });
  });

  it("kodo patikrinimas ir išdavimas", async () => {
    const { staff, offer } = await staffWithOffer();
    const client = await createUser({ name: "Jonas" });
    const r = await prisma.reservation.create({
      data: {
        clientId: client.id,
        offerId: offer.id,
        quantity: 1,
        amount: 3,
        status: "PAID",
        pickupCode: "ABCDEF",
        expiresAt: new Date(),
        paidAt: new Date(),
        payment: { create: { amount: 3, providerOperationId: "pi_fake_veiksmai", status: "SUCCEEDED" } },
      },
    });
    await prisma.offer.update({ where: { id: offer.id }, data: { pickupStart: new Date(Date.now() - 60_000) } });
    loginAs(staff);
    expect(await reservationActions.checkPickupCodeAction("xx")).toMatchObject({ ok: false });
    const checked = await reservationActions.checkPickupCodeAction("abc-def");
    expect(checked).toMatchObject({ ok: true, data: { id: r.id, clientName: "Jonas", amount: "3,00 €" } });
    expect(await reservationActions.confirmPickupAction(r.id)).toEqual({ ok: true, message: "pickupCheck.confirmed" });
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("COMPLETED");
  });
});

describe("pranešimų ir administratoriaus veiksmai", () => {
  it("pranešimai: perskaitymas, visi, nustatymai tik klientui", async () => {
    const client = await createUser();
    const n = await prisma.notification.create({
      data: { recipientId: client.id, type: "NEW_OFFER", text: "Naujas", link: "/pasiulymai/1" },
    });
    loginAs(client);
    expect(await markNotificationReadAction(n.id)).toEqual({ ok: true, data: "/pasiulymai/1" });
    expect(await markAllNotificationsReadAction()).toMatchObject({ ok: true });
    expect(await updateNotificationSettingsAction({ radiusKm: 999 })).toMatchObject({ ok: false });

    const { staff } = await staffWithOffer();
    loginAs(staff);
    expect(await redirectOf(updateNotificationSettingsAction({}))).toBe("/restoranas/pasiulymai");
  });

  it("administratorius pašalina pasiūlymą ir blokuoja vartotoją", async () => {
    const { offer } = await staffWithOffer();
    const client = await createUser();
    const admin = await createUser({ role: "ADMIN" });
    loginAs(admin);
    expect(await removeOfferAction(offer.id, { reason: "Netinkamas turinys" })).toEqual({
      ok: true,
      message: "adminOffers.removed",
    });
    expect(await removeOfferAction(offer.id, { reason: "Dar kartą" })).toMatchObject({ ok: false });
    expect(await setUserBlockedAction(client.id, true, { reason: "Pažeidimai" })).toEqual({
      ok: true,
      message: "adminUsers.blocked",
    });
    expect(await setUserBlockedAction(client.id, false, { reason: "Išsiaiškinta" })).toEqual({
      ok: true,
      message: "adminUsers.unblocked",
    });
  });
});
