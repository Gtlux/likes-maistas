import { describe, expect, it } from "vitest";

import { FakeGeocoder } from "@/server/restaurants/geocoder";
import { restaurantDetailsSchema } from "@/lib/validation/restaurants";

describe("FakeGeocoder", () => {
  it("pastovios koordinatės Vilniuje, „nerastas“ – null", async () => {
    const g = new FakeGeocoder();
    const a = await g.geocode("Gedimino pr. 1, Vilnius");
    expect(a).toEqual(await g.geocode("Gedimino pr. 1, Vilnius"));
    expect(a!.lat).toBeGreaterThan(54.6);
    expect(a!.lat).toBeLessThan(54.75);
    expect(a!.lng).toBeGreaterThan(25.2);
    expect(a!.lng).toBeLessThan(25.35);
    expect(await g.geocode("Nerastas g. 1")).toBeNull();
  });
});

describe("priminimo laiko validacija", () => {
  const base = { address: "Gedimino pr. 1", phone: "+37060000000", description: "", openingHours: "" };
  it.each([
    ["", true],
    ["17:00", true],
    ["23:59", true],
    ["24:00", false],
    ["7:00", false],
  ])("%s → %s", (reminderTime, ok) => {
    expect(restaurantDetailsSchema.safeParse({ ...base, reminderTime }).success).toBe(ok);
  });
});
