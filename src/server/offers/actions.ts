"use server";

import { revalidatePath } from "next/cache";

import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { getOwnRestaurant } from "@/server/restaurants/service";
import { requireUser } from "@/server/users/session";
import { uploadOfferPhoto } from "./photos";
import * as offers from "./service";

function refresh() {
  revalidatePath("/restoranas/pasiulymai");
  revalidatePath("/");
}

export async function uploadOfferPhotoAction(formData: FormData): Promise<ActionResult<{ url: string }>> {
  const user = await requireUser("RESTAURANT");
  return runAction("nuotraukos_įkėlimas", async () => {
    const restaurant = await getOwnRestaurant(user);
    const file = formData.get("photo");
    const url = await uploadOfferPhoto(restaurant.id, file instanceof File ? file : null);
    return { ok: true, data: { url } };
  });
}

export async function createOfferAction(values: unknown): Promise<ActionResult<{ id: number }>> {
  const user = await requireUser("RESTAURANT");
  return runAction("pasiūlymo_skelbimas", async () => {
    const offer = await offers.createOffer(user, values);
    refresh();
    return { ok: true, data: { id: offer.id }, message: "offers.published" };
  });
}

export async function updateOfferAction(offerId: number, values: unknown): Promise<ActionResult> {
  const user = await requireUser("RESTAURANT");
  return runAction("pasiūlymo_redagavimas", async (): Promise<ActionResult> => {
    await offers.updateOffer(user, offerId, values);
    refresh();
    return { ok: true, message: "offers.saved" };
  });
}

export async function cancelOfferAction(offerId: number, values: unknown): Promise<ActionResult> {
  const user = await requireUser("RESTAURANT");
  return runAction("pasiūlymo_atšaukimas", async (): Promise<ActionResult> => {
    await offers.cancelOffer(user, offerId, values);
    refresh();
    return { ok: true, message: "offers.cancelled" };
  });
}
