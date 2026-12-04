"use server";

import { CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";

import { signIn, signOut } from "@/auth";
import { prisma } from "@/lib/db";
import { roleArea, roleHome, safeNext } from "@/lib/route-access";
import { fieldErrorsOf, loginSchema } from "@/lib/validation/users";
import { clientIp, runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { checkRateLimit, RATE_LIMITS } from "./rate-limit";
import * as users from "./service";
import { requireUser } from "./session";

const RATE_LIMITED: ActionResult = { ok: false, error: "errors.rateLimited" };

export async function loginAction(values: unknown, next?: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  if (!(await checkRateLimit(`prisijungimas:${await clientIp()}`, RATE_LIMITS.login))) return RATE_LIMITED;

  try {
    await signIn("credentials", { ...parsed.data, redirect: false });
  } catch (e) {
    if (e instanceof CredentialsSignin) return { ok: false, error: `auth.errors.${e.code}` };
    throw e;
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { email: parsed.data.email }, select: { role: true } });
  const target = safeNext(next);
  // Svetimos rolės puslapis vis tiek būtų nukreiptas middleware, todėl `next` naudojamas tik tos pačios rolės zonai.
  redirect(target && (user.role === "CLIENT" || target.startsWith(roleArea(user.role))) ? target : roleHome(user.role));
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}

export async function registerClientAction(values: unknown): Promise<ActionResult> {
  return runAction("registracija", async (): Promise<ActionResult> => {
    if (!(await checkRateLimit(`registracija:${await clientIp()}`, RATE_LIMITS.register))) return RATE_LIMITED;
    await users.registerClient(values);
    return { ok: true };
  });
}

export async function resendVerificationAction(values: unknown): Promise<ActionResult> {
  return runAction("patvirtinimo_laiškas", async (): Promise<ActionResult> => {
    if (!(await checkRateLimit(`patvirtinimas:${await clientIp()}`, RATE_LIMITS.passwordReset))) return RATE_LIMITED;
    await users.resendVerification(values);
    return { ok: true, message: "auth.verificationResent" };
  });
}

export async function requestPasswordResetAction(values: unknown): Promise<ActionResult> {
  return runAction("slaptažodžio_atkūrimas", async (): Promise<ActionResult> => {
    if (!(await checkRateLimit(`atkūrimas:${await clientIp()}`, RATE_LIMITS.passwordReset))) return RATE_LIMITED;
    await users.requestPasswordReset(values);
    return { ok: true, message: "auth.resetRequested" };
  });
}

export async function resetPasswordAction(values: unknown): Promise<ActionResult> {
  return runAction("slaptažodžio_keitimas", async (): Promise<ActionResult> => {
    if (!(await checkRateLimit(`atkūrimas:${await clientIp()}`, RATE_LIMITS.passwordReset))) return RATE_LIMITED;
    await users.resetPassword(values);
    return { ok: true, message: "auth.passwordResetDone" };
  });
}

export async function updateAccountAction(values: unknown): Promise<ActionResult> {
  const user = await requireUser();
  return runAction("paskyros_keitimas", async (): Promise<ActionResult> => {
    await users.updateAccount(user.id, values);
    return { ok: true, message: "account.saved" };
  });
}

export async function deleteAccountAction(values: unknown): Promise<ActionResult> {
  const user = await requireUser("CLIENT");
  const result = await runAction<undefined>("paskyros_ištrynimas", async (): Promise<ActionResult> => {
    await users.deleteClientAccount(user.id, values);
    return { ok: true };
  });
  if (result.ok) await signOut({ redirectTo: "/" });
  return result;
}
