import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";
import { setEmailSender } from "@/server/notifications/email";
import { verifyPassword } from "@/server/users/password";
import {
  authenticate,
  createAdmin,
  DELETED_USER_NAME,
  deleteClientAccount,
  registerClient,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  updateAccount,
  verifyEmail,
} from "@/server/users/service";
import { resetDatabase } from "../helpers/db";
import { createOffer, createRestaurant, createUser, lastEmailTo, PASSWORD, tokenFromEmail } from "../helpers/factories";

beforeEach(async () => {
  await resetDatabase();
  setEmailSender(undefined);
});
afterAll(() => prisma.$disconnect());

const registration = {
  name: "Jonas Jonaitis",
  email: "Jonas@Pastas.lt",
  phone: "+370 612 34567",
  password: "Slaptas123",
  passwordConfirm: "Slaptas123",
  consent: true,
};

async function expectDomainError(p: Promise<unknown>, field: string, code: string) {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(DomainError);
  expect((e as DomainError).fieldErrors?.[field] ?? (e as DomainError).code).toBe(code);
}

describe("TS01 kliento registracija ir el. pašto patvirtinimas (R1)", () => {
  it("sukuria UNVERIFIED paskyrą, išsiunčia nuorodą, ją paspaudus – ACTIVE", async () => {
    const user = await registerClient(registration);
    expect(user).toMatchObject({ email: "jonas@pastas.lt", role: "CLIENT", status: "UNVERIFIED" });
    expect(user.passwordHash).not.toContain("Slaptas123");
    expect(await verifyPassword("Slaptas123", user.passwordHash)).toBe(true);
    expect(user.consentAt).toBeInstanceOf(Date);

    const mail = await lastEmailTo("jonas@pastas.lt");
    expect(mail?.subject).toBe("Patvirtinkite el. pašto adresą");
    const token = tokenFromEmail(mail!.text);
    // DB saugoma tik žetono maiša
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.token).not.toBe(token);
    expect(stored.tokenPurpose).toBe("VERIFY_EMAIL");

    expect((await verifyEmail(token)).result).toBe("verified");
    const active = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(active.status).toBe("ACTIVE");
    expect(active.token).toBeNull();
    // Nuoroda vienkartinė
    expect((await verifyEmail(token)).result).toBe("invalid");
  });

  it("nuoroda galioja 24 val.", async () => {
    const now = new Date();
    await registerClient(registration, now);
    const token = tokenFromEmail((await lastEmailTo("jonas@pastas.lt"))!.text);
    expect((await verifyEmail(token, new Date(now.getTime() + 25 * 3600_000))).result).toBe("expired");
    expect((await verifyEmail("neteisingas")).result).toBe("invalid");
  });

  it("pakartotinis patvirtinimo laiškas su nauja nuoroda", async () => {
    await registerClient(registration);
    const first = tokenFromEmail((await lastEmailTo("jonas@pastas.lt"))!.text);
    await resendVerification({ email: "jonas@pastas.lt" });
    const second = tokenFromEmail((await lastEmailTo("jonas@pastas.lt"))!.text);
    expect(second).not.toBe(first);
    expect((await verifyEmail(first)).result).toBe("invalid");
    expect((await verifyEmail(second)).result).toBe("verified");
  });

  it("el. pašto paslaugos klaida registracijos nenutraukia (PT5)", async () => {
    setEmailSender({ send: () => Promise.reject(new Error("neveikia")) });
    const user = await registerClient(registration);
    expect(user.status).toBe("UNVERIFIED");
    expect(await prisma.auditLog.count({ where: { action: "sistemos_klaida" } })).toBe(1);
  });
});

describe("TS02 registracijos validacija serveryje", () => {
  it("užimtas el. paštas", async () => {
    await createUser({ email: "jonas@pastas.lt" });
    await expectDomainError(registerClient(registration), "email", "validation.emailTaken");
  });
  it("per trumpas slaptažodis", async () => {
    await expectDomainError(
      registerClient({ ...registration, password: "trump", passwordConfirm: "trump" }),
      "password",
      "validation.passwordMin",
    );
  });
  it("be sutikimo", async () => {
    await expectDomainError(registerClient({ ...registration, consent: false }), "consent", "validation.consent");
  });
  it("nesutampantys slaptažodžiai", async () => {
    await expectDomainError(
      registerClient({ ...registration, passwordConfirm: "Kitas1234" }),
      "passwordConfirm",
      "validation.passwordMismatch",
    );
  });
});

describe("TS03–TS04 prisijungimas (R2)", () => {
  it("TS03 nepatvirtinta paskyra prisijungti negali", async () => {
    const u = await createUser({ status: "UNVERIFIED" });
    expect(await authenticate({ email: u.email, password: PASSWORD })).toEqual({ ok: false, reason: "unverified" });
  });

  it("užblokuota paskyra prisijungti negali", async () => {
    const u = await createUser({ status: "BLOCKED" });
    expect(await authenticate({ email: u.email, password: PASSWORD })).toEqual({ ok: false, reason: "blocked" });
  });

  it("neegzistuojantis vartotojas ir neteisingas slaptažodis – ta pati klaida", async () => {
    const u = await createUser();
    expect(await authenticate({ email: "nera@test.lt", password: PASSWORD })).toEqual({ ok: false, reason: "invalid" });
    expect(await authenticate({ email: u.email, password: "neteisingas" })).toEqual({ ok: false, reason: "invalid" });
  });

  it("sėkmingas prisijungimas nunulina skaitiklį, įrašo laiką ir žurnalą", async () => {
    const u = await createUser({ email: "Didziosios@test.lt".toLowerCase(), failedLogins: 3 });
    const r = await authenticate({ email: "DIDZIOSIOS@test.lt", password: PASSWORD });
    expect(r.ok).toBe(true);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.failedLogins).toBe(0);
    expect(after.lastLoginAt).not.toBeNull();
    expect(await prisma.auditLog.count({ where: { action: "prisijungimas", userId: u.id } })).toBe(1);
  });

  it("TS04 5 neteisingi slaptažodžiai → užrakinta 15 min., po 15 min. vėl galima", async () => {
    const u = await createUser();
    const t0 = new Date();
    for (let i = 0; i < 4; i++) {
      expect(await authenticate({ email: u.email, password: "blogas" }, t0)).toMatchObject({ reason: "invalid" });
    }
    expect(await authenticate({ email: u.email, password: "blogas" }, t0)).toMatchObject({ reason: "locked" });
    // Užrakinus net teisingas slaptažodis netinka
    const t1 = new Date(t0.getTime() + 14 * 60_000);
    expect(await authenticate({ email: u.email, password: PASSWORD }, t1)).toMatchObject({ reason: "locked" });
    const t2 = new Date(t0.getTime() + 15 * 60_000 + 1000);
    expect((await authenticate({ email: u.email, password: PASSWORD }, t2)).ok).toBe(true);
    expect(await prisma.auditLog.count({ where: { action: "paskyra_užrakinta" } })).toBe(1);
  });

  it("R2: neaktyvus restoranas prisijungus tampa patvirtintas", async () => {
    const r = await createRestaurant({ status: "INACTIVE" });
    const u = await createUser({ role: "RESTAURANT", restaurantId: r.id });
    expect((await authenticate({ email: u.email, password: PASSWORD })).ok).toBe(true);
    expect((await prisma.restaurant.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("APPROVED");
  });
});

describe("TS05 slaptažodžio atkūrimas (R4)", () => {
  it("nuoroda veikia vieną kartą", async () => {
    const u = await createUser();
    await requestPasswordReset({ email: u.email });
    const token = tokenFromEmail((await lastEmailTo(u.email))!.text);
    await resetPassword({ token, password: "Naujas1234", passwordConfirm: "Naujas1234" });
    expect((await authenticate({ email: u.email, password: "Naujas1234" })).ok).toBe(true);
    await expect(resetPassword({ token, password: "Kitas12345", passwordConfirm: "Kitas12345" })).rejects.toThrow(
      "errors.tokenInvalid",
    );
  });

  it("nuoroda galioja 1 val.", async () => {
    const u = await createUser();
    const now = new Date();
    await requestPasswordReset({ email: u.email }, now);
    const token = tokenFromEmail((await lastEmailTo(u.email))!.text);
    await expect(
      resetPassword(
        { token, password: "Naujas1234", passwordConfirm: "Naujas1234" },
        new Date(now.getTime() + 61 * 60_000),
      ),
    ).rejects.toThrow("errors.tokenExpired");
  });

  it("nežinomam el. paštui laiškas nesiunčiamas, klaidos nėra", async () => {
    await requestPasswordReset({ email: "nera@test.lt" });
    expect(await prisma.testEmail.count()).toBe(0);
  });

  it("atkūrimas atrakina paskyrą", async () => {
    const u = await createUser({ lockedUntil: new Date(Date.now() + 600_000) });
    await requestPasswordReset({ email: u.email });
    const token = tokenFromEmail((await lastEmailTo(u.email))!.text);
    await resetPassword({ token, password: "Naujas1234", passwordConfirm: "Naujas1234" });
    expect((await authenticate({ email: u.email, password: "Naujas1234" })).ok).toBe(true);
  });
});

describe("TS06 paskyros duomenų keitimas (R5)", () => {
  const base = {
    name: "Naujas Vardas",
    email: "naujas@test.lt",
    phone: "+37061111111",
    currentPassword: "",
    newPassword: "",
  };

  it("pakeičia vardą, el. paštą, telefoną", async () => {
    const u = await createUser();
    const updated = await updateAccount(u.id, base);
    expect(updated).toMatchObject({ name: "Naujas Vardas", email: "naujas@test.lt", phone: "+37061111111" });
  });

  it("naujas el. paštas užimtas → klaida", async () => {
    await createUser({ email: "naujas@test.lt" });
    const u = await createUser();
    await expectDomainError(updateAccount(u.id, base), "email", "validation.emailTaken");
  });

  it("slaptažodžio keitimui būtinas teisingas dabartinis", async () => {
    const u = await createUser();
    await expectDomainError(
      updateAccount(u.id, { ...base, newPassword: "Naujas1234" }),
      "currentPassword",
      "validation.currentPasswordRequired",
    );
    await expectDomainError(
      updateAccount(u.id, { ...base, currentPassword: "blogas", newPassword: "Naujas1234" }),
      "currentPassword",
      "validation.currentPasswordWrong",
    );
    await updateAccount(u.id, { ...base, currentPassword: PASSWORD, newPassword: "Naujas1234" });
    expect((await authenticate({ email: "naujas@test.lt", password: "Naujas1234" })).ok).toBe(true);
  });

  it("klientui telefonas privalomas, restorano paskyrai – ne", async () => {
    const c = await createUser();
    await expectDomainError(updateAccount(c.id, { ...base, phone: "" }), "phone", "validation.required");
    const r = await createUser({ role: "RESTAURANT" });
    expect((await updateAccount(r.id, { ...base, phone: "" })).phone).toBeNull();
  });
});

describe("TS07 paskyros ištrynimas (R6)", () => {
  it("su slaptažodžiu – duomenys nuasmeninami, rezervacijos lieka", async () => {
    const u = await createUser();
    await prisma.notificationSettings.create({ data: { userId: u.id, lat: 54.6, lng: 25.2 } });
    const r = await createRestaurant();
    const o = await createOffer(r.id);
    await prisma.reservation.create({
      data: { clientId: u.id, offerId: o.id, quantity: 1, amount: 3, status: "COMPLETED", expiresAt: new Date() },
    });

    await deleteClientAccount(u.id, { password: PASSWORD });

    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after).toMatchObject({ name: DELETED_USER_NAME, email: `deleted-${u.id}@invalid`, phone: null });
    expect(await verifyPassword(PASSWORD, after.passwordHash)).toBe(false);
    expect(await prisma.reservation.count({ where: { clientId: u.id } })).toBe(1);
    expect(await prisma.notificationSettings.count({ where: { userId: u.id } })).toBe(0);
    expect((await authenticate({ email: u.email, password: PASSWORD })).ok).toBe(false);
  });

  it("neteisingas slaptažodis – draudžiama", async () => {
    const u = await createUser();
    await expectDomainError(
      deleteClientAccount(u.id, { password: "blogas" }),
      "password",
      "validation.currentPasswordWrong",
    );
  });

  it("su PAID rezervacija – draudžiama", async () => {
    const u = await createUser();
    const r = await createRestaurant();
    const o = await createOffer(r.id);
    await prisma.reservation.create({
      data: { clientId: u.id, offerId: o.id, quantity: 1, amount: 3, status: "PAID", expiresAt: new Date() },
    });
    await expect(deleteClientAccount(u.id, { password: PASSWORD })).rejects.toThrow("errors.deleteHasPaidReservations");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).email).toBe(u.email);
  });

  it("restorano paskyros ištrinti negalima", async () => {
    const u = await createUser({ role: "RESTAURANT" });
    await expect(deleteClientAccount(u.id, { password: PASSWORD })).rejects.toThrow("errors.forbidden");
  });
});

describe("R7 administratoriaus sukūrimas", () => {
  it("sukuria aktyvų administratorių; tas pats el. paštas – klaida", async () => {
    const a = await createAdmin({ email: "Admin@Test.lt", password: "Admin12345" });
    expect(a).toMatchObject({ email: "admin@test.lt", role: "ADMIN", status: "ACTIVE" });
    await expectDomainError(
      createAdmin({ email: "admin@test.lt", password: "Admin12345" }),
      "email",
      "validation.emailTaken",
    );
  });
});
