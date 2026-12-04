import { z } from "zod";

/**
 * Paskyrų formų Zod schemos – naudojamos ir naršyklėje, ir serveryje (PR6).
 * Klaidų pranešimai yra `lt.json` raktai (validation.*), verčiami sąsajoje.
 */
export const PASSWORD_MIN = 8;
// bcrypt naudoja tik pirmus 72 baitus
export const PASSWORD_MAX = 72;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "validation.required")
  .max(254, "validation.tooLong")
  .pipe(z.email("validation.email"));

const name = z.string().trim().min(2, "validation.nameMin").max(100, "validation.tooLong");

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{8,20}$/, "validation.phone");

const password = z.string().min(PASSWORD_MIN, "validation.passwordMin").max(PASSWORD_MAX, "validation.passwordMax");

export const clientRegistrationSchema = z
  .object({
    name,
    email,
    phone: phoneSchema,
    password,
    passwordConfirm: z.string().min(1, "validation.required"),
    consent: z.boolean().refine((v) => v, "validation.consent"),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "validation.passwordMismatch",
  });
export type ClientRegistrationInput = z.input<typeof clientRegistrationSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "validation.required").max(200, "validation.tooLong"),
});
export type LoginInput = z.input<typeof loginSchema>;

export const emailOnlySchema = z.object({ email });
export type EmailOnlyInput = z.input<typeof emailOnlySchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1),
    password,
    passwordConfirm: z.string().min(1, "validation.required"),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "validation.passwordMismatch",
  });
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const accountUpdateSchema = z
  .object({
    name,
    email,
    phone: z.union([phoneSchema, z.literal("")]),
    currentPassword: z.string().max(200, "validation.tooLong"),
    newPassword: z.union([password, z.literal("")]),
  })
  .refine((v) => !v.newPassword || v.currentPassword.length > 0, {
    path: ["currentPassword"],
    message: "validation.currentPasswordRequired",
  });
export type AccountUpdateInput = z.input<typeof accountUpdateSchema>;

export const deleteAccountSchema = z.object({ password: z.string().min(1, "validation.required") });
export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;

/** Zod klaidos → { laukas: raktas } (pirma klaida kiekvienam laukui). */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}

/** R8: blokavimo ir atblokavimo priežastis – privaloma. */
export const blockReasonSchema = z.object({
  reason: z.string().trim().min(1, "validation.required").min(3, "validation.tooShort").max(500, "validation.tooLong"),
});
