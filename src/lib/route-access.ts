import type { UserRole } from "@prisma/client";

/** Rolės skydelio sritis (kelio pradžia). */
export function roleArea(role: UserRole): string {
  return role === "ADMIN" ? "/admin" : role === "RESTAURANT" ? "/restoranas" : "/";
}

/** Kiekvienos rolės pradžios puslapis (D2 1.2) – iš karto galutinis, kad meniu pažymėtų tinkamą punktą. */
export function roleHome(role: UserRole): string {
  return role === "ADMIN" ? "/admin/restoranai" : role === "RESTAURANT" ? "/restoranas/pasiulymai" : "/";
}

const RULES: { prefix: string; role: UserRole }[] = [
  { prefix: "/restoranas", role: "RESTAURANT" },
  { prefix: "/admin", role: "ADMIN" },
  { prefix: "/rezervacijos", role: "CLIENT" },
  { prefix: "/pranesimai", role: "CLIENT" },
  { prefix: "/paskyra", role: "CLIENT" },
];

// Puslapiai, kurių prisijungusiam vartotojui rodyti nereikia.
const GUEST_ONLY = ["/prisijungti", "/registracija"];

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Maršruto apsauga pagal rolę (SR3). Grąžina nukreipimo adresą arba `null`, jei leidžiama. */
export function routeRedirect(pathname: string, role: UserRole | null | undefined, search = ""): string | null {
  if (role && GUEST_ONLY.some((p) => matches(pathname, p))) return roleHome(role);
  const rule = RULES.find((r) => matches(pathname, r.prefix));
  if (!rule) return null;
  if (!role) return `/prisijungti?next=${encodeURIComponent(pathname + search)}`;
  if (role !== rule.role) return roleHome(role);
  return null;
}

/** Saugus `next` parametras: tik vidiniai keliai. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
