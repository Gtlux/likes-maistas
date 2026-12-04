import { describe, expect, it } from "vitest";

import { formatDate, formatDateTime, formatPrice, formatTime } from "@/lib/format";
import { discountPercent } from "@/server/offers/pricing";

describe("formatai (KR3)", () => {
  it("kaina rašoma su kableliu ir euro ženklu", () => {
    expect(formatPrice(3.5)).toBe("3,50 €");
    expect(formatPrice("12")).toBe("12,00 €");
    expect(formatPrice(0.9)).toBe("0,90 €");
  });

  it("data ir laikas rodomi Vilniaus laiku", () => {
    // 2026-11-08 16:30 UTC = 18:30 Vilniuje (žiemos laikas, UTC+2)
    const d = new Date("2026-11-08T16:30:00Z");
    expect(formatDate(d)).toBe("2026-11-08");
    expect(formatTime(d)).toBe("18:30");
    expect(formatDateTime(d)).toBe("2026-11-08 18:30");
  });

  it("vasaros laikas (UTC+3) ir dienos riba", () => {
    const d = new Date("2026-07-01T21:15:00Z");
    expect(formatDate(d)).toBe("2026-07-02");
    expect(formatTime(d)).toBe("00:15");
  });
});

describe("nuolaidos procentas (R15)", () => {
  it("apskaičiuojamas ir suapvalinamas", () => {
    expect(discountPercent(8, 3.5)).toBe(56);
    expect(discountPercent(10, 5)).toBe(50);
    expect(discountPercent(0, 0)).toBe(0);
  });
});
