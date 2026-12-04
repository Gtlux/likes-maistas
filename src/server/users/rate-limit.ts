import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";

export type RateLimitRule = { limit: number; windowSeconds: number };

/** Ribos (R36, SR5). */
export const RATE_LIMITS = {
  login: { limit: 20, windowSeconds: 15 * 60 },
  register: { limit: 10, windowSeconds: 60 * 60 },
  passwordReset: { limit: 5, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

/**
 * Fiksuoto lango ribotuvas DB lentelėje `užklausų_ribojimas`.
 * Atominis INSERT ... ON CONFLICT, todėl veikia ir su keliais programos egzemplioriais (TR4).
 * Grąžina `true`, jei užklausa leidžiama.
 */
export async function checkRateLimit(key: string, rule: RateLimitRule, now = new Date()): Promise<boolean> {
  if (!getConfig().RATE_LIMIT_ENABLED) return true;
  const windowStartLimit = new Date(now.getTime() - rule.windowSeconds * 1000);
  const rows = await prisma.$queryRaw<{ kiekis: number }[]>`
    INSERT INTO "užklausų_ribojimas" ("raktas", "kiekis", "lango_pradžia")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("raktas") DO UPDATE SET
      "kiekis" = CASE WHEN "užklausų_ribojimas"."lango_pradžia" < ${windowStartLimit} THEN 1 ELSE "užklausų_ribojimas"."kiekis" + 1 END,
      "lango_pradžia" = CASE WHEN "užklausų_ribojimas"."lango_pradžia" < ${windowStartLimit} THEN ${now} ELSE "užklausų_ribojimas"."lango_pradžia" END
    RETURNING "kiekis"`;
  return rows[0].kiekis <= rule.limit;
}
