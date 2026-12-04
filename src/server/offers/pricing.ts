/** Nuolaida % = (pradinė − nuolaidos) / pradinė × 100, suapvalinta iki sveiko skaičiaus (R15). */
export function discountPercent(originalPrice: number, discountPrice: number): number {
  if (originalPrice <= 0) return 0;
  return Math.round(((originalPrice - discountPrice) / originalPrice) * 100);
}
