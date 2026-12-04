import { describe, expect, it } from "vitest";

import { calculateCommission } from "@/server/payments/commission";

describe("TS31: komisinis ir restorano suma (R28)", () => {
  it.each([
    [3.5, 10, 0.35, 3.15],
    [7, 10, 0.7, 6.3],
    [0.05, 10, 0.01, 0.04], // 0,005 → 0,01 (pusė į viršų)
    [0.04, 10, 0, 0.04],
    [12.35, 12.5, 1.54, 10.81], // 1,54375
    [9.99, 0, 0, 9.99],
    [10, 100, 10, 0],
  ])("%s € × %s %% → %s € / %s €", (amount, percent, commission, restaurant) => {
    const r = calculateCommission(amount, percent);
    expect(Number(r.commission)).toBe(commission);
    expect(Number(r.restaurantAmount)).toBe(restaurant);
    expect(r.commission.plus(r.restaurantAmount).toNumber()).toBe(amount);
  });
});
