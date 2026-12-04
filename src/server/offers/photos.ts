import "server-only";

import { randomBytes } from "node:crypto";

import sharp from "sharp";

import { PHOTO_INPUT_MAX_BYTES, PHOTO_OUTPUT_MAX_BYTES, PHOTO_TYPES } from "@/lib/validation/offers";
import { DomainError } from "@/server/errors";
import { getImageStorage } from "./storage";

const MAX_SIDE = [1600, 1200, 900];
const QUALITY = [80, 70, 60];

/**
 * Sumažina nuotrauką iki ≤ 1 MB (TS13): WebP, ilgoji kraštinė ≤ 1600 px, EXIF pasukimas pritaikomas,
 * metaduomenys (pvz. GPS) pašalinami.
 */
export async function processPhoto(input: Buffer): Promise<Buffer> {
  for (const side of MAX_SIDE) {
    for (const quality of QUALITY) {
      const out = await sharp(input, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      if (out.length <= PHOTO_OUTPUT_MAX_BYTES) return out;
    }
  }
  throw new DomainError("offers.photoTooLarge");
}

/** R15: nuotraukos įkėlimas. Grąžina viešą URL. */
export async function uploadOfferPhoto(restaurantId: number, file: File | null): Promise<string> {
  if (!file || file.size === 0) throw new DomainError("offers.photoMissing");
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) throw new DomainError("offers.photoType");
  if (file.size > PHOTO_INPUT_MAX_BYTES) throw new DomainError("offers.photoTooLarge");
  let data: Buffer;
  try {
    data = await processPhoto(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    if (e instanceof DomainError) throw e;
    throw new DomainError("offers.photoInvalid");
  }
  const key = `restoranai/${restaurantId}/${Date.now()}-${randomBytes(6).toString("hex")}.webp`;
  return getImageStorage().save(key, data, "image/webp");
}
