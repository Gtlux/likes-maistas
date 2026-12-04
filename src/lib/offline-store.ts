/**
 * Apmokėtų rezervacijų kopija naršyklėje (9 etapas): atsiėmimo kodas matomas ir be interneto.
 * Saugoma tik tai, kas būtina atsiėmimui; išvaloma atsijungiant.
 */
export const OFFLINE_RESERVATIONS_KEY = "likes-maistas:rezervacijos";

export type OfflineReservation = {
  id: number;
  title: string;
  restaurant: string;
  address: string;
  code: string;
  pickup: string;
};

export type OfflineSnapshot = { savedAt: string; items: OfflineReservation[] };

export function saveOfflineReservations(items: OfflineReservation[], now = new Date()) {
  try {
    if (items.length === 0) localStorage.removeItem(OFFLINE_RESERVATIONS_KEY);
    else localStorage.setItem(OFFLINE_RESERVATIONS_KEY, JSON.stringify({ savedAt: now.toISOString(), items }));
  } catch {
    // Privatus režimas ar pilna saugykla – kopija tiesiog nesaugoma
  }
}

export function loadOfflineReservations(): OfflineSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_RESERVATIONS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as OfflineSnapshot;
    return Array.isArray(data.items) && typeof data.savedAt === "string" ? data : null;
  } catch {
    return null;
  }
}

export function clearOfflineReservations() {
  try {
    localStorage.removeItem(OFFLINE_RESERVATIONS_KEY);
  } catch {
    // nieko
  }
}
