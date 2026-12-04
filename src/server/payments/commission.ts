import { Prisma } from "@prisma/client";

/**
 * R28: `commission = round(amount × COMMISSION_PERCENT / 100, 2)`, `restaurantAmount = amount − commission`.
 * Skaičiuojama dešimtainiais skaičiais, apvalinama „pusė į viršų“ (TS31).
 */
export function calculateCommission(amount: Prisma.Decimal.Value, percent: number) {
  const total = new Prisma.Decimal(amount);
  const commission = total.mul(percent).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  return { commission, restaurantAmount: total.sub(commission) };
}
