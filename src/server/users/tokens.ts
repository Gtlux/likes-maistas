import { createHash, randomBytes } from "node:crypto";

/** Vienkartinis žetonas nuorodai. DB saugoma tik jo SHA-256 maiša. */
export function generateToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000; // R1
export const RESET_PASSWORD_TTL_MS = 60 * 60 * 1000; // R4
