/** Bendri PWA nustatymai (9 etapas): naudojami ir service worker'yje, ir naršyklės kode. */

/** Viešų puslapių kopijų talpykla – išvaloma atsijungiant. */
export const PAGE_CACHE = "puslapiai";

/** Puslapiai be asmeninių duomenų, kurių paskutinė kopija rodoma be ryšio. */
export function isPublicPage(pathname: string): boolean {
  return (
    pathname === "/" || pathname === "/taisykles" || pathname === "/privatumas" || /^\/pasiulymai\/\d+$/.test(pathname)
  );
}

/** Išvalo viešų puslapių kopijas (jose antraštėje gali būti prisijungusio vartotojo vardas). */
export async function clearPageCache() {
  try {
    if (typeof caches !== "undefined") await caches.delete(PAGE_CACHE);
  } catch {
    // talpykla nepasiekiama – nieko
  }
}
