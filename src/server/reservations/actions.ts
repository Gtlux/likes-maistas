"use server";

import type { ReservationStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { requireUser } from "@/server/users/session";
import * as reservations from "./service";

export async function reserveAction(offerId: number, quantity: number): Promise<ActionResult> {
  const user = await requireUser("CLIENT");
  let id: number | undefined;
  const result = await runAction("rezervavimas", async (): Promise<ActionResult> => {
    id = (await reservations.reserve(user, { offerId, quantity })).reservationId;
    return { ok: true };
  });
  if (id) redirect(`/rezervacijos/${id}/apmoketi`);
  return result;
}

export async function cancelPendingReservationAction(reservationId: number): Promise<ActionResult> {
  const user = await requireUser("CLIENT");
  return runAction("apmokėjimo_atšaukimas", async (): Promise<ActionResult> => {
    await reservations.cancelPendingReservation(user, reservationId);
    revalidatePath("/rezervacijos");
    return { ok: true, message: "reservations.paymentCancelled" };
  });
}

export async function cancelReservationAction(reservationId: number): Promise<ActionResult> {
  const user = await requireUser("CLIENT");
  return runAction("rezervacijos_atšaukimas", async (): Promise<ActionResult> => {
    await reservations.cancelReservationByClient(user, reservationId);
    revalidatePath("/rezervacijos");
    return { ok: true, message: "reservations.cancelled" };
  });
}

/** Apmokėjimo lango apklausai, kol laukiama webhook. */
export async function reservationStatusAction(reservationId: number): Promise<ReservationStatus | null> {
  const user = await requireUser("CLIENT");
  const r = await reservations.getClientReservation(user, reservationId);
  return r?.status ?? null;
}
