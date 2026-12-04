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
