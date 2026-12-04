import bcrypt from "bcryptjs";

export const PASSWORD_MIN_LENGTH = 8;
const BCRYPT_ROUNDS = 10;

/** Saugoma tik bcrypt maiša (R1). */
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
