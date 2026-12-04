import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { formatDate, formatTime } from "@/lib/format";
import { serverT } from "@/lib/i18n-server";
import { runOnce } from "@/server/once";
import { notify } from "./service";

/** R31: klientui primenama likus 30 min. iki atsiėmimo pradžios. */
export const PICKUP_REMINDER_MS = 30 * 60 * 1000;
/** Restorano priminimas siunčiamas per valandą nuo nustatyto laiko (jei laiko užduotis vėluoja). */
const POST_REMINDER_WINDOW_MIN = 60;

/**
 * R31: priminimai apmokėtų rezervacijų klientams, kai iki atsiėmimo pradžios liko ≤ 30 min.
 * Kad nebūtų siunčiama du kartus, kiekvienai rezervacijai – vienas raktas. Grąžina pranešimų ID.
 */
export async function sendPickupReminders(now = new Date()): Promise<number[]> {
  const due = await prisma.reservation.findMany({
    where: {
      status: "PAID",
      offer: { pickupStart: { gt: now, lte: new Date(now.getTime() + PICKUP_REMINDER_MS) } },
    },
    include: { offer: { include: { restaurant: { select: { name: true, address: true } } } } },
    orderBy: { id: "asc" },
    take: 500,
  });
  const t = serverT();
  const ids: number[] = [];
  for (const r of due) {
    const minutes = Math.max(1, Math.round((r.offer.pickupStart.getTime() - now.getTime()) / 60_000));
    const id = await runOnce(`priminimas-rezervacija-${r.id}`, "priminimas", (tx) =>
      notify(
        {
          recipientId: r.clientId,
          type: "PICKUP_REMINDER",
          text: t("notifications.text.pickupReminder", {
            minutes,
            start: formatTime(r.offer.pickupStart),
            end: formatTime(r.offer.pickupEnd),
            restaurant: r.offer.restaurant.name,
            address: r.offer.restaurant.address,
            code: r.pickupCode ?? "",
            title: r.offer.title,
          }),
          link: `/rezervacijos/${r.id}/apmoketi`,
          emailRequired: true,
        },
        tx,
      ),
    );
    if (id !== undefined) ids.push(id);
  }
  return ids;
}

/** „HH:mm“ → minutės nuo vidurnakčio. */
function minutesOf(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * R31: kasdienis priminimas restoranui paskelbti likusį maistą jo nustatytu laiku (`reminderTime`,
 * Europe/Vilnius). Siunčiamas vieną kartą per vietinę dieną. Grąžina pranešimų ID.
 */
export async function sendPostReminders(now = new Date()): Promise<number[]> {
  const tz = getConfig().APP_TIMEZONE;
  const today = formatDate(now, tz);
  const nowMin = minutesOf(formatTime(now, tz))!;
  const restaurants = await prisma.restaurant.findMany({
    where: { status: "APPROVED", reminderTime: { not: null }, account: { status: "ACTIVE" } },
    select: { id: true, name: true, reminderTime: true, account: { select: { id: true } } },
  });
  const t = serverT();
  const ids: number[] = [];
  for (const r of restaurants) {
    const at = minutesOf(r.reminderTime!);
    if (at === null || !r.account || nowMin < at || nowMin >= at + POST_REMINDER_WINDOW_MIN) continue;
    const id = await runOnce(`priminimas-restoranas-${r.id}-${today}`, "priminimas", (tx) =>
      notify(
        {
          recipientId: r.account!.id,
          type: "POST_REMINDER",
          text: t("notifications.text.postReminder", { name: r.name }),
          link: "/restoranas/pasiulymai/naujas",
          emailRequired: true,
        },
        tx,
      ),
    );
    if (id !== undefined) ids.push(id);
  }
  return ids;
}
