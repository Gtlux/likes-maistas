import { describe, expect, it } from "vitest";

import { offerStatusFromSlug, OFFER_STATUS_SLUGS } from "@/lib/offer-status";
import { notificationSettingsSchema } from "@/lib/validation/notifications";
import { pickupCodeSchema, reserveSchema } from "@/lib/validation/reservations";
import { blockReasonSchema } from "@/lib/validation/users";
import { isReservable } from "@/server/offers/service";

const NOW = new Date("2026-11-08T16:00:00Z");
const later = new Date(NOW.getTime() + 3600_000);

describe("TS18, R20: ar pasiūlymą galima rezervuoti", () => {
  it("tik ACTIVE, su likučiu ir nepasibaigęs", () => {
    expect(isReservable({ status: "ACTIVE", remainingQuantity: 1, pickupEnd: later }, NOW)).toBe(true);
    expect(isReservable({ status: "ACTIVE", remainingQuantity: 0, pickupEnd: later }, NOW)).toBe(false);
    expect(isReservable({ status: "ACTIVE", remainingQuantity: 3, pickupEnd: NOW }, NOW)).toBe(false);
    for (const status of ["SOLD_OUT", "CLOSED", "CANCELLED", "REMOVED"] as const) {
      expect(isReservable({ status, remainingQuantity: 3, pickupEnd: later }, NOW)).toBe(false);
    }
  });
});

describe("pasiūlymo būsenų filtras URL'e", () => {
  it("kiekviena būsena turi unikalų lietuvišką pavadinimą ir atvirkščiai", () => {
    for (const [status, slug] of Object.entries(OFFER_STATUS_SLUGS)) expect(offerStatusFromSlug(slug)).toBe(status);
    expect(new Set(Object.values(OFFER_STATUS_SLUGS)).size).toBe(5);
    expect(offerStatusFromSlug("nezinomas")).toBeUndefined();
    expect(offerStatusFromSlug(undefined)).toBeUndefined();
  });
});

describe("TS18, TS28: rezervacijos ir kodo validacija", () => {
  it("kiekis 1–999, sveikasis", () => {
    expect(reserveSchema.safeParse({ offerId: "5", quantity: "2" }).data).toEqual({ offerId: 5, quantity: 2 });
    for (const quantity of [0, 1.5, 1000, "abc"]) {
      expect(reserveSchema.safeParse({ offerId: 5, quantity }).success).toBe(false);
    }
  });

  it("kodas – 6 simboliai, tarpai ir brūkšniai ignoruojami", () => {
    expect(pickupCodeSchema.parse({ code: "k7p-2qx" })).toEqual({ code: "K7P2QX" });
    expect(pickupCodeSchema.safeParse({ code: "" }).error?.issues[0].message).toBe("validation.required");
    expect(pickupCodeSchema.safeParse({ code: "ABC12" }).error?.issues[0].message).toBe("pickupCheck.codeFormat");
    expect(pickupCodeSchema.safeParse({ code: "ABC12!" }).success).toBe(false);
  });
});

describe("TS36: pranešimų nustatymai (R33)", () => {
  const valid = { locationConsent: true, address: "Vilnius", lat: 54.68, lng: 25.27, radiusKm: 5, emailConsent: false };

  it("spindulys 1–20 km", () => {
    expect(notificationSettingsSchema.safeParse(valid).success).toBe(true);
    for (const radiusKm of [0, 21, 2.5]) {
      expect(notificationSettingsSchema.safeParse({ ...valid, radiusKm }).error?.issues[0].message).toBe(
        "settings.radiusRange",
      );
    }
  });

  it("koordinatės ribose arba tuščios", () => {
    expect(notificationSettingsSchema.safeParse({ ...valid, lat: null, lng: null }).success).toBe(true);
    expect(notificationSettingsSchema.safeParse({ ...valid, lat: 91 }).success).toBe(false);
    expect(notificationSettingsSchema.safeParse({ ...valid, lng: -181 }).success).toBe(false);
  });
});

describe("TS38: blokavimo priežastis (R8)", () => {
  it("privaloma, 3–500 simbolių", () => {
    expect(blockReasonSchema.safeParse({ reason: "  " }).error?.issues[0].message).toBe("validation.required");
    expect(blockReasonSchema.safeParse({ reason: "ab" }).error?.issues[0].message).toBe("validation.tooShort");
    expect(blockReasonSchema.safeParse({ reason: "x".repeat(501) }).error?.issues[0].message).toBe(
      "validation.tooLong",
    );
    expect(blockReasonSchema.parse({ reason: "  Pažeidimai " })).toEqual({ reason: "Pažeidimai" });
  });
});
