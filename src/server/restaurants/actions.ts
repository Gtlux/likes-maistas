"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { clientIp, runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { checkRateLimit, RATE_LIMITS } from "@/server/users/rate-limit";
import { requireUser } from "@/server/users/session";
import * as restaurants from "./service";

export async function registerRestaurantAction(values: unknown): Promise<ActionResult> {
  return runAction("restorano_registracija", async (): Promise<ActionResult> => {
    if (!(await checkRateLimit(`registracija:${await clientIp()}`, RATE_LIMITS.register))) {
      return { ok: false, error: "errors.rateLimited" };
    }
    await restaurants.registerRestaurant(values);
    return { ok: true };
  });
}

export async function updateRestaurantDetailsAction(values: unknown): Promise<ActionResult> {
  const user = await requireUser("RESTAURANT");
  return runAction("restorano_duomenys", async (): Promise<ActionResult> => {
    await restaurants.updateRestaurantDetails(user, values);
    revalidatePath("/restoranas", "layout");
    return { ok: true, message: "restaurantDetails.saved" };
  });
}

export async function startPayoutOnboardingAction(): Promise<ActionResult> {
  const user = await requireUser("RESTAURANT");
  let url: string | undefined;
  const result = await runAction("išmokų_sąskaita", async (): Promise<ActionResult> => {
    url = await restaurants.startPayoutOnboarding(user);
    return { ok: true };
  });
  if (url) redirect(url);
  return result;
}

export async function approveRestaurantAction(restaurantId: number): Promise<ActionResult> {
  const admin = await requireUser("ADMIN");
  return runAction("restorano_patvirtinimas", async (): Promise<ActionResult> => {
    await restaurants.approveRestaurant(admin.id, restaurantId);
    revalidatePath("/admin/restoranai");
    return { ok: true, message: "adminRestaurants.approved" };
  });
}

export async function rejectRestaurantAction(restaurantId: number, values: unknown): Promise<ActionResult> {
  const admin = await requireUser("ADMIN");
  return runAction("restorano_atmetimas", async (): Promise<ActionResult> => {
    await restaurants.rejectRestaurant(admin.id, restaurantId, values);
    revalidatePath("/admin/restoranai");
    return { ok: true, message: "adminRestaurants.rejected" };
  });
}
