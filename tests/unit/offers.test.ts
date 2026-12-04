import { describe, expect, it } from "vitest";

import { boundingBox, formatDistance, haversineKm } from "@/lib/geo";
import { parseSearchParams, searchQuery } from "@/lib/search-params";
import { offerSchema, parseAllergens, serializeAllergens } from "@/lib/validation/offers";

describe("geo", () => {
  it("Haversino atstumas ir stačiakampis", () => {
    const vilnius = { lat: 54.6872, lng: 25.2797 };
    const kaunas = { lat: 54.8985, lng: 23.9036 };
    expect(haversineKm(vilnius, kaunas)).toBeCloseTo(91.5, 0);
    expect(haversineKm(vilnius, vilnius)).toBe(0);
    const box = boundingBox(vilnius, 5);
    expect(haversineKm(vilnius, { lat: box.maxLat, lng: vilnius.lng })).toBeCloseTo(5, 1);
    expect(haversineKm(vilnius, { lat: vilnius.lat, lng: box.maxLng })).toBeCloseTo(5, 1);
    expect(formatDistance(0.4)).toBe("0,4 km");
  });
});

describe("alergenai", () => {
  it("kodai saugomi nustatyta tvarka, nežinomi atmetami", () => {
    expect(serializeAllergens(["MILK", "GLUTEN"])).toBe("GLUTEN,MILK");
    expect(parseAllergens("GLUTEN, MILK,blogas")).toEqual(["GLUTEN", "MILK"]);
  });
});

describe("TS13: pasiūlymo schema (naršyklė ir serveris)", () => {
  const now = new Date("2026-11-22T10:00:00Z");
  const base = {
    title: "Rinkinys",
    description: "Aprašymas",
    allergens: ["NONE"],
    quantity: "999",
    originalPrice: "8",
    discountPrice: "7,99",
    pickupStart: "2026-11-22T18:00",
    pickupEnd: "2026-11-22T18:01",
    photoUrl: "",
  };
  it("ribinės reikšmės tinka", () => {
    const r = offerSchema(now).parse(base);
    expect(r.quantity).toBe(999);
    expect(r.discountPrice).toBe(7.99);
  });
  it("trys skaitmenys po kablelio ir neigiamos kainos netinka", () => {
    expect(offerSchema(now).safeParse({ ...base, discountPrice: "1,999" }).success).toBe(false);
    expect(offerSchema(now).safeParse({ ...base, discountPrice: "-1" }).success).toBe(false);
  });
});

describe("paieškos URL", () => {
  it("netinkamos reikšmės pakeičiamos numatytosiomis", () => {
    expect(parseSearchParams({ spindulys: "7", kaina: "abc", laikas: "vakar", lat: "100" })).toEqual({
      radius: 3,
      pickup: "any",
      lat: undefined,
      lng: undefined,
      address: undefined,
      maxPrice: undefined,
    });
  });
  it("atvirkštinis keitimas", () => {
    const p = parseSearchParams({ lat: "54.1", lng: "25.2", spindulys: "10", kaina: "5", laikas: "rytoj" });
    expect(p).toMatchObject({ lat: 54.1, lng: 25.2, radius: 10, maxPrice: 5, pickup: "tomorrow" });
    expect(searchQuery(p)).toBe("lat=54.10000&lng=25.20000&spindulys=10&kaina=5&laikas=rytoj");
    expect(searchQuery(parseSearchParams({ adresas: "Gedimino pr. 1" }))).toBe("adresas=Gedimino+pr.+1");
  });
});
