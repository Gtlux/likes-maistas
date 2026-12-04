import "server-only";

import { headers } from "next/headers";

import { auditError } from "@/server/admin/audit";
import { DomainError, type ActionResult } from "@/server/errors";

/** Vykdo serverio veiksmą ir verslo klaidas paverčia atsakymu formai (PN3, PN4). */
export async function runAction<T>(name: string, fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: e.code, fieldErrors: e.fieldErrors };
    await auditError(name, e);
    return { ok: false, error: "errors.unexpected" };
  }
}

/** Kliento IP adresas užklausų ribojimui (R36). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "nežinomas";
}
