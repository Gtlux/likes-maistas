import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { formatDate, formatTime } from "@/lib/format";
import { auditError } from "@/server/admin/audit";
import { sendPickupReminders, sendPostReminders } from "@/server/notifications/reminders";
import { deliverEmails, processEmailQueue } from "@/server/notifications/service";
import { closeExpiredOffers } from "@/server/offers/service";
import { processPendingPayouts, retryRefunds } from "@/server/payments/service";
import { expireReservations, markNoShows } from "@/server/reservations/service";
import { markInactiveRestaurants } from "@/server/restaurants/service";

/** Kasdienis neaktyvių restoranų žymėjimas – po 03:00 vietiniu laiku (R34 8 žingsnis). */
export const DAILY_TASK_TIME = "03:00";

export type TickResult = Record<string, number | "klaida" | "praleista">;

/**
 * R34: laiko užduotys, kviečiamos kas minutę. Kiekvienas žingsnis idempotentiškas ir vykdomas atskirai:
 * vieno klaida užregistruojama žurnale ir netrukdo kitiems.
 */
export async function runTick(now = new Date()): Promise<TickResult> {
  const result: TickResult = {};
  const step = async (name: string, fn: () => Promise<number | "praleista">) => {
    try {
      result[name] = await fn();
    } catch (e) {
      result[name] = "klaida";
      await auditError(`cron_${name}`, e);
    }
  };

  await step("galiojimas", () => expireReservations(now));
  await step("pasiūlymų_uždarymas", () => closeExpiredOffers(now));
  await step("neatsiėmimai", () => markNoShows(now));
  await step("išmokos", () => processPendingPayouts(now));
  await step("grąžinimai", () => retryRefunds(now));
  await step("priminimai", async () => {
    const ids = [...(await sendPickupReminders(now)), ...(await sendPostReminders(now))];
    await deliverEmails(ids);
    return ids.length;
  });
  await step("laiškai", () => processEmailQueue());
  await step("neaktyvumas", () => dailyInactivity(now));
  return result;
}

/** Kartą per parą (po 03:00): vykdoma, jei šiandien dar nevykdyta; žymė įrašoma po sėkmingo vykdymo. */
async function dailyInactivity(now: Date): Promise<number | "praleista"> {
  const tz = getConfig().APP_TIMEZONE;
  if (formatTime(now, tz) < DAILY_TASK_TIME) return "praleista";
  const key = `neaktyvumas-${formatDate(now, tz)}`;
  if (await prisma.processedEvent.findUnique({ where: { id: key } })) return "praleista";
  const count = await markInactiveRestaurants(now);
  await prisma.processedEvent.upsert({
    where: { id: key },
    create: { id: key, type: "kasdienė_užduotis" },
    update: {},
  });
  return count;
}
