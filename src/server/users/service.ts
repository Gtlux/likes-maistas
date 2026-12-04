import { randomBytes } from "node:crypto";
import type { User } from "@prisma/client";
import type { z } from "zod";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import {
  accountUpdateSchema,
  clientRegistrationSchema,
  deleteAccountSchema,
  emailOnlySchema,
  fieldErrorsOf,
  loginSchema,
  resetPasswordSchema,
} from "@/lib/validation/users";
import { audit, auditError } from "@/server/admin/audit";
import { DomainError } from "@/server/errors";
import { getEmailSender } from "@/server/notifications/email";
import { resetPasswordTemplate, verifyEmailTemplate } from "@/server/notifications/templates";
import { hashPassword, verifyPassword } from "./password";
import { generateToken, hashToken, RESET_PASSWORD_TTL_MS, VERIFY_EMAIL_TTL_MS } from "./tokens";

export const MAX_FAILED_LOGINS = 5; // R2
export const LOCK_DURATION_MS = 15 * 60 * 1000; // R2
export const DELETED_USER_NAME = "Ištrintas vartotojas"; // R6

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw new DomainError("errors.validation", fieldErrorsOf(r.error));
  return r.data;
}

function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002";
}

// ---------- El. pašto patvirtinimas ----------

/** Sukuria naują patvirtinimo žetoną ir išsiunčia laišką. Laiško klaida registracijos nenutraukia (PT5). */
export async function sendVerificationEmail(user: Pick<User, "id" | "name" | "email">, now = new Date()) {
  const { token, hash } = generateToken();
  await prisma.user.update({
    where: { id: user.id },
    data: { token: hash, tokenPurpose: "VERIFY_EMAIL", tokenExpiresAt: new Date(now.getTime() + VERIFY_EMAIL_TTL_MS) },
  });
  const url = `${getConfig().APP_URL}/patvirtinti?token=${encodeURIComponent(token)}`;
  try {
    await getEmailSender().send({ to: user.email, ...verifyEmailTemplate(user.name, url) });
  } catch (e) {
    await auditError("el_pašto_patvirtinimo_laiškas", e);
  }
}

/** R1: kliento registracija. Paskyra sukuriama UNVERIFIED ir išsiunčiama patvirtinimo nuoroda. */
export async function registerClient(input: unknown, now = new Date()) {
  const data = parse(clientRegistrationSchema, input);
  if (await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } })) {
    throw DomainError.field("email", "validation.emailTaken");
  }
  let user: User;
  try {
    user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        passwordHash: await hashPassword(data.password),
        role: "CLIENT",
        status: "UNVERIFIED",
        consentAt: now,
      },
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw DomainError.field("email", "validation.emailTaken");
    throw e;
  }
  await audit({ userId: user.id, action: "registracija", entityType: "vartotojas", entityId: user.id });
  await sendVerificationEmail(user, now);
  return user;
}

export type VerifyResult = "verified" | "invalid" | "expired";

/** R1: paspaudus nuorodą paskyra tampa ACTIVE. Grąžina patvirtintą vartotoją, kad kiti moduliai galėtų reaguoti. */
export async function verifyEmail(token: string, now = new Date()): Promise<{ result: VerifyResult; user?: User }> {
  if (!token) return { result: "invalid" };
  const user = await prisma.user.findUnique({ where: { token: hashToken(token) } });
  if (!user || user.tokenPurpose !== "VERIFY_EMAIL" || user.status !== "UNVERIFIED") return { result: "invalid" };
  if (!user.tokenExpiresAt || user.tokenExpiresAt < now) return { result: "expired" };
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { status: "ACTIVE", token: null, tokenPurpose: null, tokenExpiresAt: null },
  });
  await audit({ userId: user.id, action: "el_pašto_patvirtinimas", entityType: "vartotojas", entityId: user.id });
  return { result: "verified", user: updated };
}

/** Pakartotinis patvirtinimo laiškas. Atsakymas visada vienodas, kad nebūtų atskleista, ar paskyra egzistuoja. */
export async function resendVerification(input: unknown, now = new Date()) {
  const { email } = parse(emailOnlySchema, input);
  const user = await prisma.user.findUnique({ where: { email } });
  if (user?.status === "UNVERIFIED") await sendVerificationEmail(user, now);
}

// ---------- Prisijungimas ----------

export type AuthFailure = "invalid" | "locked" | "unverified" | "blocked";
export type AuthResult = { ok: true; user: User } | { ok: false; reason: AuthFailure; lockedUntil?: Date };

// Maiša, su kuria lyginama, kai vartotojas nerastas – kad atsakymo laikas neatskleistų paskyros buvimo.
let dummyHash: Promise<string> | undefined;

/**
 * R2: prisijungimas. Po 5 nesėkmingų bandymų iš eilės paskyra užrakinama 15 min.,
 * sėkmingai prisijungus skaitiklis nunulinamas. Prisijungti gali tik ACTIVE paskyra.
 */
export async function authenticate(input: unknown, now = new Date()): Promise<AuthResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
    await verifyPassword(password, await dummyHash);
    await audit({ action: "prisijungimas_nesėkmingas", entityType: "vartotojas", entityId: "-", data: { email } });
    return { ok: false, reason: "invalid" };
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    return { ok: false, reason: "locked", lockedUntil: user.lockedUntil };
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    const failed = user.failedLogins + 1;
    const lock = failed >= MAX_FAILED_LOGINS;
    const lockedUntil = lock ? new Date(now.getTime() + LOCK_DURATION_MS) : null;
    await prisma.user.update({
      where: { id: user.id },
      // Užrakinus skaitiklis nunulinamas, kad po užrakto vėl būtų 5 bandymai.
      data: { failedLogins: lock ? 0 : failed, lockedUntil },
    });
    await audit({
      userId: user.id,
      action: lock ? "paskyra_užrakinta" : "prisijungimas_nesėkmingas",
      entityType: "vartotojas",
      entityId: user.id,
    });
    return lock ? { ok: false, reason: "locked", lockedUntil: lockedUntil! } : { ok: false, reason: "invalid" };
  }

  if (user.status === "UNVERIFIED") return { ok: false, reason: "unverified" };
  if (user.status === "BLOCKED") return { ok: false, reason: "blocked" };

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now },
    });
    // R2, R14: neaktyvus restoranas, jo paskyrai prisijungus, vėl tampa patvirtintas.
    if (u.role === "RESTAURANT" && u.restaurantId) {
      const r = await tx.restaurant.updateMany({
        where: { id: u.restaurantId, status: "INACTIVE" },
        data: { status: "APPROVED" },
      });
      if (r.count > 0) {
        await audit(
          { userId: u.id, action: "restoranas_aktyvuotas", entityType: "restoranas", entityId: u.restaurantId },
          tx,
        );
      }
    }
    await audit({ userId: u.id, action: "prisijungimas", entityType: "vartotojas", entityId: u.id }, tx);
    return u;
  });
  return { ok: true, user: updated };
}

// ---------- Slaptažodžio atkūrimas ----------

/** R4: vienkartinė nuoroda, galioja 1 val. Atsakymas visada vienodas. */
export async function requestPasswordReset(input: unknown, now = new Date()) {
  const { email } = parse(emailOnlySchema, input);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") return;
  const { token, hash } = generateToken();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      token: hash,
      tokenPurpose: "RESET_PASSWORD",
      tokenExpiresAt: new Date(now.getTime() + RESET_PASSWORD_TTL_MS),
    },
  });
  const url = `${getConfig().APP_URL}/atkurti?token=${encodeURIComponent(token)}`;
  try {
    await getEmailSender().send({ to: user.email, ...resetPasswordTemplate(user.name, url) });
  } catch (e) {
    await auditError("slaptažodžio_atkūrimo_laiškas", e);
  }
}

export async function resetPassword(input: unknown, now = new Date()) {
  const data = parse(resetPasswordSchema, input);
  const user = await prisma.user.findUnique({ where: { token: hashToken(data.token) } });
  if (!user || user.tokenPurpose !== "RESET_PASSWORD" || user.status !== "ACTIVE") {
    throw new DomainError("errors.tokenInvalid");
  }
  if (!user.tokenExpiresAt || user.tokenExpiresAt < now) throw new DomainError("errors.tokenExpired");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(data.password),
      token: null,
      tokenPurpose: null,
      tokenExpiresAt: null,
      failedLogins: 0,
      lockedUntil: null,
    },
  });
  await audit({ userId: user.id, action: "slaptažodis_atkurtas", entityType: "vartotojas", entityId: user.id });
}

// ---------- Paskyros keitimas ir ištrynimas ----------

/** R5: vardas, el. paštas, telefonas, slaptažodis (keičiant būtinas dabartinis). */
export async function updateAccount(userId: number, input: unknown) {
  const data = parse(accountUpdateSchema, input);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

  if (user.role === "CLIENT" && !data.phone) throw DomainError.field("phone", "validation.required");

  let passwordHash: string | undefined;
  if (data.newPassword) {
    if (!(await verifyPassword(data.currentPassword, user.passwordHash))) {
      throw DomainError.field("currentPassword", "validation.currentPasswordWrong");
    }
    passwordHash = await hashPassword(data.newPassword);
  }

  if (data.email !== user.email) {
    const taken = await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } });
    if (taken) throw DomainError.field("email", "validation.emailTaken");
  }

  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });
    await audit({
      userId,
      action: "paskyra_pakeista",
      entityType: "vartotojas",
      entityId: userId,
      data: { emailChanged: data.email !== user.email, passwordChanged: !!passwordHash },
    });
    return updated;
  } catch (e) {
    if (isUniqueViolation(e)) throw DomainError.field("email", "validation.emailTaken");
    throw e;
  }
}

/**
 * R6: kliento paskyros ištrynimas su slaptažodžiu. Draudžiama, kol yra PAID rezervacijų.
 * Asmens duomenys nuasmeninami, rezervacijos ir mokėjimai lieka (DB4).
 */
export async function deleteClientAccount(userId: number, input: unknown) {
  const { password } = parse(deleteAccountSchema, input);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.role !== "CLIENT") throw new DomainError("errors.forbidden");
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw DomainError.field("password", "validation.currentPasswordWrong");
  }

  await prisma.$transaction(async (tx) => {
    const paid = await tx.reservation.count({ where: { clientId: userId, status: "PAID" } });
    if (paid > 0) throw new DomainError("errors.deleteHasPaidReservations");
    await tx.notificationSettings.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { recipientId: userId } });
    await tx.user.update({
      where: { id: userId },
      data: {
        name: DELETED_USER_NAME,
        email: `deleted-${userId}@invalid`,
        phone: null,
        passwordHash: await hashPassword(randomBytes(32).toString("hex")),
        token: null,
        tokenPurpose: null,
        tokenExpiresAt: null,
      },
    });
    await audit({ userId, action: "paskyra_ištrinta", entityType: "vartotojas", entityId: userId }, tx);
  });
}

// ---------- Administratorius ----------

/** R7: administratorių sukuria kūrėjas komanda `npm run create-admin`. */
export async function createAdmin(input: { email: string; password: string; name?: string }, now = new Date()) {
  const { email, password } = parse(loginSchema.extend({ password: clientRegistrationSchema.shape.password }), input);
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw DomainError.field("email", "validation.emailTaken");
  }
  const user = await prisma.user.create({
    data: {
      name: input.name?.trim() || "Administratorius",
      email,
      passwordHash: await hashPassword(password),
      role: "ADMIN",
      status: "ACTIVE",
      consentAt: now,
    },
  });
  await audit({ action: "administratorius_sukurtas", entityType: "vartotojas", entityId: user.id });
  return user;
}
