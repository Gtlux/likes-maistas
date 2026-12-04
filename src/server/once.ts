import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

/**
 * Vykdo `fn` vieną kartą pagal raktą (R34: žingsniai idempotentiški). Raktas įrašomas `apdoroti_įvykiai`
 * toje pačioje transakcijoje, todėl lygiagretus ar pakartotinis kvietimas nieko nedaro ir grąžina `undefined`.
 */
export async function runOnce<T>(
  key: string,
  type: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T | undefined> {
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.processedEvent.create({ data: { id: key, type } });
      return fn(tx);
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return undefined;
    throw e;
  }
}
