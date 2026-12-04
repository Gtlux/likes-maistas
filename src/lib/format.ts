/**
 * Datų, laiko ir kainų formatai (KR3): data `2026-11-08`, laikas `18:30`, kaina `3,50 €`.
 * Rodoma pagal konfigūruojamą laiko juostą (numatytai Europe/Vilnius), DB saugoma UTC.
 */
export const DEFAULT_TIMEZONE = "Europe/Vilnius";

function parts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) map[p.type] = p.value;
  return map;
}

export function formatDate(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  const p = parts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function formatTime(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  const p = parts(date, timeZone);
  return `${p.hour}:${p.minute}`;
}

export function formatDateTime(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  return `${formatDate(date, timeZone)} ${formatTime(date, timeZone)}`;
}

/** Kaina eurais: `3,50 €`. Priima skaičių, eilutę arba Prisma Decimal. */
export function formatPrice(value: number | string | { toString(): string }, currency = "EUR"): string {
  const n = typeof value === "number" ? value : Number(value.toString());
  const symbol = currency === "EUR" ? "€" : currency;
  const [int, frac] = Math.abs(n).toFixed(2).split(".");
  return `${n < 0 ? "−" : ""}${int},${frac} ${symbol}`;
}
