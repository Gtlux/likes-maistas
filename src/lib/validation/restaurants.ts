import { z } from "zod";

import { PASSWORD_MAX, PASSWORD_MIN, phoneSchema } from "./users";

export const RESTAURANT_TYPES = ["RESTAURANT", "CAFE", "BAKERY", "SHOP"] as const;

const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min <= 1 ? "validation.required" : "validation.tooShort")
    .max(max, "validation.tooLong");

const address = text(5, 200);
const optionalText = (max: number) => z.string().trim().max(max, "validation.tooLong");

/** R9: restorano registracija (maketas wfr). */
export const restaurantRegistrationSchema = z
  .object({
    name: text(2, 120),
    // Lietuvos juridinio asmens kodas – 9 skaitmenys (seni – 7)
    companyCode: z
      .string()
      .trim()
      .regex(/^(\d{7}|\d{9})$/, "validation.companyCode"),
    type: z.enum(RESTAURANT_TYPES, "validation.required"),
    phone: phoneSchema,
    address,
    vmvtNumber: text(2, 50),
    accountName: text(2, 100),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, "validation.required")
      .max(254, "validation.tooLong")
      .pipe(z.email("validation.email")),
    password: z.string().min(PASSWORD_MIN, "validation.passwordMin").max(PASSWORD_MAX, "validation.passwordMax"),
    passwordConfirm: z.string().min(1, "validation.required"),
    consent: z.boolean().refine((v) => v, "validation.consent"),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "validation.passwordMismatch",
  });
export type RestaurantRegistrationInput = z.input<typeof restaurantRegistrationSchema>;

/** R12: keičiami restorano duomenys (pavadinimas, įmonės kodas ir VMVT nr. – ne). */
export const restaurantDetailsSchema = z.object({
  address,
  phone: phoneSchema,
  description: optionalText(1000),
  openingHours: optionalText(200),
  reminderTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "validation.time")]),
});
export type RestaurantDetailsInput = z.input<typeof restaurantDetailsSchema>;

/** R11: atmetimo priežastis privaloma. */
export const rejectSchema = z.object({ reason: text(3, 500) });
export type RejectInput = z.input<typeof rejectSchema>;
