import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";
import { setEmailSender } from "@/server/notifications/email";
import { setPayoutAccounts } from "@/server/payments/payout-accounts";
import { setGeocoder } from "@/server/restaurants/geocoder";
import {
  approveRestaurant,
  canPublish,
  completePayoutOnboarding,
  countPendingRegistrations,
  getRegistration,
  listRegistrations,
  onRestaurantAccountVerified,
  registerRestaurant,
  rejectRestaurant,
  startPayoutOnboarding,
  updateRestaurantDetails,
} from "@/server/restaurants/service";
import { authenticate, verifyEmail } from "@/server/users/service";
import { resetDatabase } from "../helpers/db";
import { createRestaurant, createUser, lastEmailTo, PASSWORD, tokenFromEmail } from "../helpers/factories";

beforeEach(async () => {
  await resetDatabase();
  setEmailSender(undefined);
  setGeocoder(undefined);
  setPayoutAccounts(undefined);
});
afterAll(() => prisma.$disconnect());

const registration = {
  name: "Kepykla „Duona“",
  companyCode: "304123456",
  type: "BAKERY",
  phone: "+370 600 00000",
  address: "Gedimino pr. 5, Vilnius",
  vmvtNumber: "LT 13-00-000",
  accountName: "Kepykla Duona",
  email: "info@duona.lt",
  password: PASSWORD,
  passwordConfirm: PASSWORD,
  consent: true,
};

async function registerAndVerify(input = registration) {
  const user = await registerRestaurant(input);
  const token = tokenFromEmail((await lastEmailTo(input.email.toLowerCase()))!.text);
  const { user: verified } = await verifyEmail(token);
  await onRestaurantAccountVerified(verified!);
  return prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: { restaurant: true } });
}

async function errorOf(p: Promise<unknown>): Promise<DomainError> {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(DomainError);
  return e as DomainError;
}

describe("TS08 restorano registracija (R9)", () => {
  it("sukuria PENDING restoraną ir UNVERIFIED paskyrą su koordinatėmis", async () => {
    const user = await registerRestaurant(registration);
    const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: user.restaurantId! } });
    expect(user).toMatchObject({ role: "RESTAURANT", status: "UNVERIFIED", name: "Kepykla Duona" });
    expect(r).toMatchObject({ status: "PENDING", type: "BAKERY", companyCode: "304123456" });
    expect(Number(r.lat)).toBeGreaterThan(54);
    expect(await lastEmailTo("info@duona.lt")).not.toBeNull();
  });

  it("administratorius nemato ir negauna pranešimo, kol el. paštas nepatvirtintas", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const user = await registerRestaurant(registration);
    expect(await listRegistrations("PENDING")).toHaveLength(0);
    expect(await countPendingRegistrations()).toBe(0);
    expect(await getRegistration(user.restaurantId!)).toBeNull();
    expect(await prisma.notification.count()).toBe(0);
    await expect(approveRestaurant(admin.id, user.restaurantId!)).rejects.toThrow("errors.notFound");

    await registerAndVerifyExisting(user.email);
    expect(await listRegistrations("PENDING")).toHaveLength(1);
    const n = await prisma.notification.findFirstOrThrow({ where: { recipientId: admin.id } });
    expect(n).toMatchObject({ type: "NEW_RESTAURANT_REGISTRATION", emailRequired: true, emailSent: true });
    expect((await lastEmailTo(admin.email))?.subject).toBe("Nauja restorano registracija");
  });

  it("adresas nerastas → klaida prie lauko; paslauga neveikia → bendra klaida", async () => {
    const e1 = await errorOf(registerRestaurant({ ...registration, address: "Nerastas adresas 1" }));
    expect(e1.fieldErrors?.address).toBe("validation.addressNotFound");
    setGeocoder({ geocode: () => Promise.reject(new Error("neveikia")) });
    expect((await errorOf(registerRestaurant(registration))).code).toBe("errors.geocoderUnavailable");
    expect(await prisma.restaurant.count()).toBe(0);
  });

  it("validacija: įmonės kodas, sutikimas", async () => {
    const e = await errorOf(registerRestaurant({ ...registration, companyCode: "12ab", consent: false }));
    expect(e.fieldErrors).toMatchObject({ companyCode: "validation.companyCode", consent: "validation.consent" });
  });

  it("užimtas kliento el. paštas → klaida", async () => {
    await createUser({ email: "info@duona.lt" });
    expect((await errorOf(registerRestaurant(registration))).fieldErrors?.email).toBe("validation.emailTaken");
  });
});

async function registerAndVerifyExisting(email: string) {
  const token = tokenFromEmail((await lastEmailTo(email))!.text);
  const { user } = await verifyEmail(token);
  await onRestaurantAccountVerified(user!);
}

describe("TS09 administratoriaus sprendimas (R11)", () => {
  it("patvirtina: APPROVED, pranešimas ir laiškas restoranui, žurnalas", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const user = await registerAndVerify();
    await approveRestaurant(admin.id, user.restaurantId!);
    expect((await prisma.restaurant.findUniqueOrThrow({ where: { id: user.restaurantId! } })).status).toBe("APPROVED");
    const n = await prisma.notification.findFirstOrThrow({ where: { recipientId: user.id } });
    expect(n).toMatchObject({ type: "REGISTRATION_APPROVED", emailSent: true });
    expect((await lastEmailTo(user.email))?.subject).toBe("Registracija patvirtinta");
    expect(await prisma.auditLog.count({ where: { action: "restoranas_patvirtintas", userId: admin.id } })).toBe(1);
    // Antras sprendimas negalimas
    await expect(rejectRestaurant(admin.id, user.restaurantId!, { reason: "Vėlai" })).rejects.toThrow(
      "errors.alreadyDecided",
    );
  });

  it("atmeta su privaloma priežastimi, laiške – priežastis", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const user = await registerAndVerify();
    const e = await errorOf(rejectRestaurant(admin.id, user.restaurantId!, { reason: "" }));
    expect(e.fieldErrors?.reason).toBe("validation.tooShort");
    await rejectRestaurant(admin.id, user.restaurantId!, { reason: "Neteisingas VMVT numeris" });
    const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: user.restaurantId! } });
    expect(r).toMatchObject({ status: "REJECTED", rejectionReason: "Neteisingas VMVT numeris" });
    const mail = await lastEmailTo(user.email);
    expect(mail?.subject).toBe("Registracija atmesta");
    expect(mail?.text).toContain("Neteisingas VMVT numeris");
  });

  it("laiško klaida sprendimo nenutraukia – pranešimas lieka eilėje (PT5)", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const user = await registerAndVerify();
    setEmailSender({ send: () => Promise.reject(new Error("neveikia")) });
    await approveRestaurant(admin.id, user.restaurantId!);
    const n = await prisma.notification.findFirstOrThrow({ where: { recipientId: user.id } });
    expect(n).toMatchObject({ emailRequired: true, emailSent: false });
  });
});

describe("TS10 pakartotinė registracija po atmetimo (R10)", () => {
  it("seni įrašai ištrinami, žurnale lieka ankstesnis sprendimas", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const old = await registerAndVerify();
    await rejectRestaurant(admin.id, old.restaurantId!, { reason: "Trūksta duomenų" });

    const fresh = await registerRestaurant({ ...registration, name: "Kepykla „Nauja“", email: "INFO@duona.lt" });
    expect(fresh.id).not.toBe(old.id);
    expect(await prisma.user.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.restaurant.findUnique({ where: { id: old.restaurantId! } })).toBeNull();
    const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: fresh.restaurantId! } });
    expect(r).toMatchObject({ status: "PENDING", name: "Kepykla „Nauja“" });

    const log = await prisma.auditLog.findMany({
      where: { entityType: "restoranas", entityId: String(old.restaurantId) },
    });
    expect(log.map((l) => l.action)).toEqual(
      expect.arrayContaining(["restoranas_atmestas", "pakartotinė_registracija"]),
    );
    expect(log.find((l) => l.action === "pakartotinė_registracija")?.data).toMatchObject({
      atmetimoPriežastis: "Trūksta duomenų",
    });
  });

  it("laukiantis ar patvirtintas restoranas tuo pačiu el. paštu – klaida", async () => {
    await registerRestaurant(registration);
    expect((await errorOf(registerRestaurant(registration))).fieldErrors?.email).toBe("validation.emailTaken");
  });
});

describe("TS11 restorano duomenų keitimas (R12)", () => {
  const details = {
    address: "Gedimino pr. 9, Vilnius",
    phone: "+37060000009",
    description: "Šviežia duona",
    openingHours: "I–V 7–20",
    reminderTime: "17:30",
  };

  it("pakeitus adresą koordinatės perskaičiuojamos, pavadinimas nekeičiamas", async () => {
    const r = await createRestaurant({ address: "Senas g. 1, Vilnius", lat: 1, lng: 1 });
    const u = await createUser({ role: "RESTAURANT", restaurantId: r.id });
    const updated = await updateRestaurantDetails(u, { ...details, name: "Kitas" });
    expect(updated).toMatchObject({ address: details.address, reminderTime: "17:30", name: r.name });
    expect(Number(updated.lat)).not.toBe(1);

    // Tas pats adresas – geokoderis nekviečiamas
    setGeocoder({ geocode: () => Promise.reject(new Error("neturėjo būti kviečiama")) });
    await updateRestaurantDetails(u, { ...details, phone: "+37060000010" });
  });

  it("neteisingas priminimo laikas, tik APPROVED restoranas", async () => {
    const r = await createRestaurant();
    const u = await createUser({ role: "RESTAURANT", restaurantId: r.id });
    expect(
      (await errorOf(updateRestaurantDetails(u, { ...details, reminderTime: "25:00" }))).fieldErrors?.reminderTime,
    ).toBe("validation.time");
    await prisma.restaurant.update({ where: { id: r.id }, data: { status: "PENDING" } });
    expect((await errorOf(updateRestaurantDetails(u, details))).code).toBe("errors.restaurantNotApproved");
  });

  it("kliento paskyra restorano duomenų keisti negali (SR3)", async () => {
    const c = await createUser();
    expect((await errorOf(updateRestaurantDetails(c, details))).code).toBe("errors.forbidden");
  });
});

describe("TS12 išmokų sąskaita (R13)", () => {
  it("be sąskaitos skelbti negalima; susiejus – galima", async () => {
    const r = await createRestaurant({ payoutAccountId: null });
    const u = await createUser({ role: "RESTAURANT", restaurantId: r.id });
    expect(canPublish(r)).toBe(false);

    const url = await startPayoutOnboarding(u);
    const accountId = new URL(url).searchParams.get("account")!;
    expect(accountId).toMatch(/^acct_fake_/);
    expect(await completePayoutOnboarding(u, accountId)).toBe("linked");
    const after = await prisma.restaurant.findUniqueOrThrow({ where: { id: r.id } });
    expect(after.payoutAccountId).toBe(accountId);
    expect(canPublish(after)).toBe(true);
    expect(canPublish({ ...after, status: "INACTIVE" })).toBe(false);
  });

  it("svetimo restorano sąskaitos prijungti negalima", async () => {
    const r1 = await createRestaurant({ payoutAccountId: null });
    const r2 = await createRestaurant({ payoutAccountId: null });
    const u1 = await createUser({ role: "RESTAURANT", restaurantId: r1.id });
    const u2 = await createUser({ role: "RESTAURANT", restaurantId: r2.id });
    const accountId = new URL(await startPayoutOnboarding(u2)).searchParams.get("account")!;
    expect(await completePayoutOnboarding(u1, accountId)).toBe("invalid");
    expect(await completePayoutOnboarding(u1, "acct_neegzistuoja")).toBe("invalid");
    expect((await prisma.restaurant.findUniqueOrThrow({ where: { id: r1.id } })).payoutAccountId).toBeNull();
  });

  it("nebaigtas onboarding – sąskaita neįrašoma", async () => {
    setPayoutAccounts({
      createAccount: async () => "acct_x",
      onboardingLink: async () => "https://connect.stripe.com/x",
      getAccount: async (id) => ({ id, restaurantId: r.id, detailsSubmitted: false }),
    });
    const r = await createRestaurant({ payoutAccountId: null });
    const u = await createUser({ role: "RESTAURANT", restaurantId: r.id });
    expect(await completePayoutOnboarding(u, "acct_x")).toBe("incomplete");
    expect((await prisma.restaurant.findUniqueOrThrow({ where: { id: r.id } })).payoutAccountId).toBeNull();
  });

  it("R2: neaktyvus restoranas prisijungus atsinaujina ir vėl gali skelbti", async () => {
    const r = await createRestaurant({ status: "INACTIVE", payoutAccountId: "acct_1" });
    const u = await createUser({ role: "RESTAURANT", restaurantId: r.id });
    await authenticate({ email: u.email, password: PASSWORD });
    expect(canPublish(await prisma.restaurant.findUniqueOrThrow({ where: { id: r.id } }))).toBe(true);
  });
});
