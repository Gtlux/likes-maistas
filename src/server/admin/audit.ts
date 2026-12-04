import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

type Db = Prisma.TransactionClient | typeof prisma;

/** Veiksmų žurnalo įrašas (R35). `userId = null` – veiksmą atliko sistema. */
export async function audit(
  entry: {
    userId?: number | null;
    action: string;
    entityType: string;
    entityId: string | number;
    data?: Prisma.InputJsonValue;
    /** Įvykio laikas; numatyta – dabar (testams ir laiko užduotims). */
    at?: Date;
  },
  db: Db = prisma,
) {
  await db.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: String(entry.entityId),
      data: entry.data,
      ...(entry.at ? { createdAt: entry.at } : {}),
    },
  });
}

/** Sistemos klaidos registravimas žurnale; pati klaida niekada neišmetama toliau. */
export async function auditError(where: string, error: unknown) {
  try {
    await audit({
      action: "sistemos_klaida",
      entityType: "sistema",
      entityId: where,
      data: { message: error instanceof Error ? error.message : String(error) },
    });
  } catch {
    console.error(`[${where}]`, error);
  }
}
