import type { User } from "@prisma/client";

import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";

/**
 * Nepavykę grąžinimai (R27): po 3 pakartojimų REFUND_FAILED. Administratorius juos sutvarko rankiniu būdu
 * teikėjo (Stripe) skydelyje pagal operacijos ID.
 */
export async function listFailedRefunds(admin: User) {
  if (admin.role !== "ADMIN") throw new DomainError("errors.forbidden");
  return prisma.payment.findMany({
    where: { status: "REFUND_FAILED" },
    include: {
      reservation: {
        select: {
          id: true,
          cancelledAt: true,
          client: { select: { name: true, email: true } },
          offer: { select: { title: true, restaurant: { select: { name: true } } } },
        },
      },
    },
    orderBy: { id: "desc" },
  });
}

/** Meniu ženkleliui. */
export async function countFailedRefunds(): Promise<number> {
  return prisma.payment.count({ where: { status: "REFUND_FAILED" } });
}
