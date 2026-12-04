import type { NextAuthConfig } from "next-auth";

import { routeRedirect } from "@/lib/route-access";

/** R3 (SR9): administratoriaus sesija baigiasi po 8 val., kitų – po 30 d. neaktyvumo. */
export const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60;

/** Sesijos taisyklės be DB – naudojamos ir `middleware.ts` (edge), ir serveryje. */
export function isSessionExpired(token: { role?: string; loginAt?: number }, now = Date.now()): boolean {
  return token.role === "ADMIN" && typeof token.loginAt === "number" && now - token.loginAt > ADMIN_SESSION_MS;
}

export const authConfig = {
  trustHost: true,
  pages: { signIn: "/prisijungti" },
  // JWT slapukas atnaujinamas įkeliant puslapį (middleware.ts, S118), todėl 30 d. skaičiuojamos nuo paskutinio aktyvumo.
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_S },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = Number(user.id);
        token.role = user.role;
        token.loginAt = Date.now();
      }
      if (isSessionExpired(token)) return null;
      return token;
    },
    session({ session, token }) {
      if (token.uid && token.role) {
        session.user.id = String(token.uid);
        session.user.role = token.role;
      }
      return session;
    },
    authorized({ auth, request }) {
      const { pathname, search } = request.nextUrl;
      const target = routeRedirect(pathname, auth?.user?.role ?? null, search);
      if (target) return Response.redirect(new URL(target, request.nextUrl));
      return true;
    },
  },
} satisfies NextAuthConfig;
