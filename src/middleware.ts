import NextAuth from "next-auth";

import { authConfig } from "@/auth.config";

// Maršrutų apsauga pagal rolę (SR3). Kiekvienas serverio veiksmas papildomai tikrina rolę ir duomenų savininką.
export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|xml|json|webmanifest|js)$).*)",
  ],
};
