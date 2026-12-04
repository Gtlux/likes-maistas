import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authConfig } from "@/auth.config";
import { authenticate, type AuthFailure } from "@/server/users/service";

/** Prisijungimo klaida su priežasties kodu (rodomas vartotojui). */
export class LoginError extends CredentialsSignin {
  constructor(reason: AuthFailure) {
    super();
    this.code = reason;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const result = await authenticate(credentials);
        if (!result.ok) throw new LoginError(result.reason);
        const { user } = result;
        return { id: String(user.id), name: user.name, email: user.email, role: user.role };
      },
    }),
  ],
});
