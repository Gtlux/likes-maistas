import { z } from "zod";

import { QUANTITY_MAX } from "./offers";

/** R20: rezervacijos užklausa. */
export const reserveSchema = z.object({
  offerId: z.coerce.number().int().positive(),
  quantity: z.coerce
    .number()
    .int("validation.quantity")
    .min(1, "validation.quantity")
    .max(QUANTITY_MAX, "validation.quantity"),
});

/** „Mano rezervacijos“ filtras (wfk5). */
export const RESERVATION_FILTERS = ["visos", "aktyvios", "istorija"] as const;
export type ReservationFilter = (typeof RESERVATION_FILTERS)[number];

/** Įvestas atsiėmimo kodas: be tarpų ir brūkšnių, didžiosiomis raidėmis (R25). */
export function normalizePickupCode(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}

/** R25: darbuotojo įvestas kodas – 6 raidės arba skaitmenys (R23). */
export const pickupCodeSchema = z.object({
  code: z
    .string()
    .transform(normalizePickupCode)
    .pipe(
      z
        .string()
        .min(1, "validation.required")
        .regex(/^[A-Z0-9]{6}$/, "pickupCheck.codeFormat"),
    ),
});
