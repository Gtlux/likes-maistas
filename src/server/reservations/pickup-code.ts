import { randomInt } from "node:crypto";

/** R23: be panašių simbolių (0/O, 1/I) – 32 simboliai. */
export const PICKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const PICKUP_CODE_LENGTH = 6;

export function generatePickupCode(): string {
  let code = "";
  for (let i = 0; i < PICKUP_CODE_LENGTH; i++) code += PICKUP_CODE_ALPHABET[randomInt(PICKUP_CODE_ALPHABET.length)];
  return code;
}

/** Įvestas kodas: be tarpų, didžiosiomis raidėmis (darbuotojo laukui, 6 etapas). */
export function normalizePickupCode(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}
