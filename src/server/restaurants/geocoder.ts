import { getConfig } from "@/lib/config";

export type Coordinates = { lat: number; lng: number };

/** Adreso geokodavimo sąsaja (R9, R12). `null` – adresas nerastas. */
export interface Geocoder {
  geocode(address: string): Promise<Coordinates | null>;
}

/**
 * Nominatim (OpenStreetMap). Naudojimo taisyklės: savas User-Agent ir ne dažniau
 * nei 1 užklausa per sekundę – užklausos šiame egzemplioriuje vykdomos eilėje.
 */
export class NominatimGeocoder implements Geocoder {
  private queue: Promise<unknown> = Promise.resolve();
  private last = 0;

  constructor(
    private readonly userAgent: string,
    private readonly countryCode: string,
  ) {}

  geocode(address: string): Promise<Coordinates | null> {
    const run = this.queue.then(async () => {
      const wait = this.last + 1100 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.last = Date.now();
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("q", address);
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("limit", "1");
      url.searchParams.set("countrycodes", this.countryCode.toLowerCase());
      const res = await fetch(url, { headers: { "User-Agent": this.userAgent, "Accept-Language": "lt" } });
      if (!res.ok) throw new Error(`Nominatim klaida ${res.status}`);
      const rows = (await res.json()) as { lat: string; lon: string }[];
      if (rows.length === 0) return null;
      return { lat: Number(rows[0].lat), lng: Number(rows[0].lon) };
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}

/**
 * Netikras geokoderis testams ir demonstracijai: grąžina pastovias koordinates Vilniuje,
 * apskaičiuotas iš adreso teksto. Adresas su žodžiu „nerastas“ – nerandamas.
 */
export class FakeGeocoder implements Geocoder {
  async geocode(address: string): Promise<Coordinates | null> {
    if (/nerastas/i.test(address)) return null;
    let h = 0;
    for (const ch of address.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const lat = 54.6872 + ((h % 1000) / 1000 - 0.5) * 0.06;
    const lng = 25.2797 + ((Math.floor(h / 1000) % 1000) / 1000 - 0.5) * 0.1;
    return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  }
}

let geocoder: Geocoder | undefined;

export function getGeocoder(): Geocoder {
  if (!geocoder) {
    const c = getConfig();
    geocoder =
      c.GEOCODER === "nominatim" ? new NominatimGeocoder(c.NOMINATIM_USER_AGENT, c.APP_COUNTRY) : new FakeGeocoder();
  }
  return geocoder;
}

export function setGeocoder(g: Geocoder | undefined) {
  geocoder = g;
}
