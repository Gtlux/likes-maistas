"use server";

import { revalidatePath } from "next/cache";

import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { removeOffer } from "@/server/offers/service";
import { setUserBlocked } from "@/server/users/service";
import { requireUser } from "@/server/users/session";

/** R17: administratorius pašalina pasiūlymą (wf10). */
export async function removeOfferAction(offerId: number, values: unknown): Promise<ActionResult> {
  const admin = await requireUser("ADMIN");
  return runAction("pasiūlymo_pašalinimas", async (): Promise<ActionResult> => {
    await removeOffer(admin, offerId, values);
    revalidatePath("/admin/pasiulymai");
    revalidatePath("/");
    return { ok: true, message: "adminOffers.removed" };
  });
}

/** R8: blokavimas ir atblokavimas (wf12). */
export async function setUserBlockedAction(userId: number, blocked: boolean, values: unknown): Promise<ActionResult> {
  const admin = await requireUser("ADMIN");
  return runAction(blocked ? "paskyros_blokavimas" : "paskyros_atblokavimas", async (): Promise<ActionResult> => {
    await setUserBlocked(admin, userId, blocked, values);
    revalidatePath("/admin/vartotojai");
    return { ok: true, message: blocked ? "adminUsers.blocked" : "adminUsers.unblocked" };
  });
}
