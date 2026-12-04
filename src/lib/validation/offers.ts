import { z } from "zod";

import { localInputToDate } from "@/lib/format";

/** Alergenai (TS6, maketas wf6). DB saugomi kodai, atskirti kableliais; rodomi išversti. */
export const ALLERGENS = ["GLUTEN", "MILK", "EGGS", "NUTS", "SOY", "FISH", "SESAME", "OTHER", "NONE"] as const;
export type Allergen = (typeof ALLERGENS)[number];

export function serializeAllergens(list: readonly string[]): string {
  return ALLERGENS.filter((a) => list.includes(a)).join(",");
}

export function parseAllergens(value: string): Allergen[] {
  const parts = value.split(",").map((s) => s.trim());
  return ALLERGENS.filter((a) => parts.includes(a));
}

export const QUANTITY_MAX = 999;
export const PRICE_MAX = 9999.99;
export const PHOTO_INPUT_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_OUTPUT_MAX_BYTES = 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const text = (min: number, max: number) =>
  z.string().trim().min(1, "validation.required").min(min, "validation.tooShort").max(max, "validation.tooLong");

/** Kaina eurais – priimamas ir kablelis („3,50“). */
const price = z
  .string()
  .trim()
  .min(1, "validation.required")
  .regex(/^\d{1,4}([.,]\d{1,2})?$/, "validation.price")
  .transform((v) => Number(v.replace(",", ".")))
  .refine((v) => v > 0 && v <= PRICE_MAX, "validation.price");

const quantity = z
  .string()
  .trim()
  .min(1, "validation.required")
  .regex(/^\d+$/, "validation.quantity")
  .transform(Number)
  .refine((v) => v >= 1 && v <= QUANTITY_MAX, "validation.quantity");

const localDateTime = z
  .string()
  .min(1, "validation.required")
  .refine((v) => localInputToDate(v) !== null, "validation.dateTime")
  .transform((v) => localInputToDate(v)!);

/**
 * R15: pasiūlymo forma. Reikšmės – formos eilutės, transformuojamos į skaičius ir UTC datas.
 * Laikas „dabar“ tikrinamas `offerSchema(now)` – naršyklėje ir serveryje.
 */
export function offerSchema(now: Date = new Date()) {
  return z
    .object({
      title: text(2, 120),
      description: text(2, 1000),
      allergens: z
        .array(z.enum(ALLERGENS))
        .min(1, "validation.allergens")
        .refine((a) => !(a.includes("NONE") && a.length > 1), "validation.allergensNone"),
      quantity,
      originalPrice: price,
      discountPrice: price,
      pickupStart: localDateTime,
      pickupEnd: localDateTime,
      photoUrl: z.string().max(500),
    })
    .superRefine((v, ctx) => {
      if (v.discountPrice >= v.originalPrice) {
        ctx.addIssue({ code: "custom", path: ["discountPrice"], message: "validation.discountPrice" });
      }
      if (v.pickupEnd <= v.pickupStart) {
        ctx.addIssue({ code: "custom", path: ["pickupEnd"], message: "validation.pickupEnd" });
      } else if (v.pickupEnd <= now) {
        ctx.addIssue({ code: "custom", path: ["pickupEnd"], message: "validation.pickupEndPast" });
      }
    });
}
export type OfferInput = z.input<ReturnType<typeof offerSchema>>;
export type OfferValues = z.output<ReturnType<typeof offerSchema>>;

/** R17: atšaukimo / pašalinimo priežastis. */
export const offerReasonSchema = z.object({ reason: text(3, 500) });

export const RADII_KM = [1, 3, 5, 10, 20] as const;
export const PICKUP_FILTERS = ["any", "today", "tomorrow"] as const;

/** R19: paieškos parametrai iš URL. Netinkamos reikšmės pakeičiamos numatytosiomis. */
export const searchSchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional().catch(undefined),
  lng: z.coerce.number().min(-180).max(180).optional().catch(undefined),
  address: z.string().trim().max(200).optional().catch(undefined),
  radius: z.coerce
    .number()
    .refine((r) => (RADII_KM as readonly number[]).includes(r))
    .default(3)
    .catch(3),
  maxPrice: z.coerce.number().positive().max(PRICE_MAX).optional().catch(undefined),
  pickup: z.enum(PICKUP_FILTERS).default("any").catch("any"),
});
export type SearchParams = z.output<typeof searchSchema>;
