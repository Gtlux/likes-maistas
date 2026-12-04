import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/server/users/rate-limit";
import { resetDatabase } from "../helpers/db";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("R36 užklausų dažnio ribojimas", () => {
  const rule = { limit: 3, windowSeconds: 60 };

  it("leidžia iki ribos, vėliau atmeta; naujame lange vėl leidžia", async () => {
    const t0 = new Date();
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await checkRateLimit("ip:1", rule, t0));
    expect(results).toEqual([true, true, true, false]);
    expect(await checkRateLimit("ip:2", rule, t0)).toBe(true);
    expect(await checkRateLimit("ip:1", rule, new Date(t0.getTime() + 61_000))).toBe(true);
  });

  it("lygiagrečios užklausos skaičiuojamos atomiškai", async () => {
    const t0 = new Date();
    const results = await Promise.all(Array.from({ length: 10 }, () => checkRateLimit("ip:3", rule, t0)));
    expect(results.filter(Boolean)).toHaveLength(3);
  });
});
