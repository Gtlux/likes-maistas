import "server-only";

import type { User, UserRole } from "@prisma/client";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { roleHome } from "@/lib/route-access";

/**
 * Dabartinis vartotojas iš DB. Grąžina `null`, jei neprisijungęs arba paskyra nebeaktyvi
 * (užblokuota ar ištrinta po sesijos sukūrimo).
 */
export async function getCurrentUser(): Promise<User | null> {
  const session = await auth();
  const id = Number(session?.user?.id);
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.status !== "ACTIVE") return null;
  return user;
}

/** Reikalauja prisijungusio vartotojo su viena iš rolių (SR3). Kitaip – nukreipia. */
export async function requireUser(...roles: UserRole[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/prisijungti");
  if (roles.length > 0 && !roles.includes(user.role)) redirect(roleHome(user.role));
  return user;
}
