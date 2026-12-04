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

/** Laiko juostos poslinkis minutėmis konkrečiu momentu (pvz. Vilniuje +120 arba +180). */
function tzOffsetMinutes(date: Date, timeZone: string): number {
  const p = parts(date, timeZone);
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
}

/**
 * `datetime-local` reikšmė („2026-11-22T18:00“), suprantama kaip vietinis laikas, → UTC Date (KR3).
 * Grąžina `null`, jei reikšmė neteisinga.
 */
export function localInputToDate(value: string, timeZone = DEFAULT_TIMEZONE): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, d, h, mi));
  // Dvi iteracijos – teisingai ir prie vasaros laiko ribos.
  let result = new Date(guess.getTime() - tzOffsetMinutes(guess, timeZone) * 60000);
  result = new Date(guess.getTime() - tzOffsetMinutes(result, timeZone) * 60000);
  return Number.isNaN(result.getTime()) ? null : result;
}

/** UTC Date → `datetime-local` reikšmė vietiniu laiku. */
export function dateToLocalInput(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  return `${formatDate(date, timeZone)}T${formatTime(date, timeZone)}`;
}

export type RelativeDay = "today" | "tomorrow" | "yesterday" | null;

/** Ar data yra šiandien / rytoj / vakar vietiniu laiku. */
export function relativeDay(date: Date, now = new Date(), timeZone = DEFAULT_TIMEZONE): RelativeDay {
  const day = (d: Date) => Date.parse(`${formatDate(d, timeZone)}T00:00:00Z`) / 86_400_000;
  const diff = day(date) - day(now);
  return diff === 0 ? "today" : diff === 1 ? "tomorrow" : diff === -1 ? "yesterday" : null;
}

/** Vietinės dienos [pradžia, pabaiga) UTC laikais; `offsetDays` – 0 šiandien, 1 rytoj. */
export function localDayRange(now: Date, offsetDays: number, timeZone = DEFAULT_TIMEZONE): [Date, Date] {
  const today = formatDate(now, timeZone);
  const base = new Date(`${today}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + offsetDays);
  const next = new Date(base);
  next.setUTCDate(next.getUTCDate() + 1);
  return [
    localInputToDate(`${formatDate(base, "UTC")}T00:00`, timeZone)!,
    localInputToDate(`${formatDate(next, "UTC")}T00:00`, timeZone)!,
  ];
}

/** Vietinės dienos `2026-11-21` [pradžia, pabaiga) UTC laikais; `null`, jei data neteisinga. */
export function localDateRange(date: string, timeZone = DEFAULT_TIMEZONE): [Date, Date] | null {
  const base = new Date(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(base.getTime()) || formatDate(base, "UTC") !== date)
    return null;
  const next = new Date(base);
  next.setUTCDate(next.getUTCDate() + 1);
  return [
    localInputToDate(`${date}T00:00`, timeZone)!,
    localInputToDate(`${formatDate(next, "UTC")}T00:00`, timeZone)!,
  ];
}
