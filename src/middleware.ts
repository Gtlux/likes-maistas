import NextAuth from "next-auth";
import type { NextFetchEvent, NextRequest } from "next/server";

import { authConfig } from "@/auth.config";

// Maršrutų apsauga pagal rolę (SR3). Kiekvienas serverio veiksmas papildomai tikrina rolę ir duomenų savininką.
const { auth } = NextAuth(authConfig);
const authMiddleware = auth as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response | undefined>;

/**
 * Auth.js kiekvienoje užklausoje atnaujina sesijos slapuką (R3: 30 d. nuo paskutinio aktyvumo). Jei RSC užklausa
 * (perėjimas, išankstinis įkėlimas) ar serverio veiksmas išsiųstas dar prieš atsijungimą, jos atsakymas atkurdavo
 * ką tik ištrintą slapuką. Todėl slapukas atnaujinamas tik įkeliant visą puslapį (S118).
 */
export async function middleware(req: NextRequest, ev: NextFetchEvent) {
  const res = await authMiddleware(req, ev);
  // Next.js iš middleware užklausos pašalina `rsc` antraštes, todėl pilnas puslapis atpažįstamas pagal `Accept`.
  if (!res || isDocumentRequest(req)) return res;
  const cookies = res.headers.getSetCookie();
  if (!cookies.some(isSessionCookie)) return res;
  res.headers.delete("set-cookie");
  for (const c of cookies) if (!isSessionCookie(c)) res.headers.append("set-cookie", c);
  return res;
}

function isDocumentRequest(req: NextRequest): boolean {
  return req.method === "GET" && (req.headers.get("accept") ?? "").includes("text/html");
}

function isSessionCookie(cookie: string): boolean {
  return /^(__Secure-)?authjs\.session-token(\.\d+)?=/.test(cookie);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|xml|json|webmanifest|js)$).*)",
  ],
};
