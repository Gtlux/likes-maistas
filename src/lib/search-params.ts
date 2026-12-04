import { searchSchema, type SearchParams } from "@/lib/validation/offers";

/** Paieškos parametrai URL'e lietuviškai: `?adresas=…&spindulys=3&kaina=5&laikas=siandien`. */
export type RawSearchParams = Record<string, string | string[] | undefined>;

const PICKUP_SLUGS = { today: "siandien", tomorrow: "rytoj" } as const;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export function parseSearchParams(raw: RawSearchParams): SearchParams {
  const laikas = first(raw.laikas);
  return searchSchema.parse({
    lat: first(raw.lat),
    lng: first(raw.lng),
    address: first(raw.adresas),
    radius: first(raw.spindulys),
    maxPrice: first(raw.kaina),
    pickup: laikas === PICKUP_SLUGS.today ? "today" : laikas === PICKUP_SLUGS.tomorrow ? "tomorrow" : "any",
  });
}

/** Grąžina URL užklausos eilutę (be „?“) – nuorodoms į pasiūlymą ir atgal. */
export function searchQuery(p: SearchParams): string {
  const q = new URLSearchParams();
  if (p.lat !== undefined && p.lng !== undefined) {
    q.set("lat", p.lat.toFixed(5));
    q.set("lng", p.lng.toFixed(5));
  } else if (p.address) q.set("adresas", p.address);
  if (p.radius !== 3) q.set("spindulys", String(p.radius));
  if (p.maxPrice !== undefined) q.set("kaina", String(p.maxPrice));
  if (p.pickup !== "any") q.set("laikas", PICKUP_SLUGS[p.pickup]);
  return q.toString();
}
