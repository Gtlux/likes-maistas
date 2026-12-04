import type { NotificationType, Prisma } from "@prisma/client";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { boundingBox, formatDistance, haversineKm } from "@/lib/geo";
import { serverT } from "@/lib/i18n-server";
import { NOTIFY_RADIUS_MAX } from "@/lib/validation/notifications";
import { auditError } from "@/server/admin/audit";
import { getEmailSender } from "./email";
import { notificationEmailTemplate } from "./templates";

type Db = Prisma.TransactionClient | typeof prisma;

export type NotifyInput = {
  recipientId: number;
  type: NotificationType;
  text: string;
  link?: string;
  /** Paskyros, rezervacijų, mokėjimų ir registracijos įvykiai – laiškas visada (R29). */
  emailRequired?: boolean;
};

/**
 * Sukuria pranešimą (R29). Kviečiama transakcijos viduje; el. laiškai išsiunčiami
 * po transakcijos per `deliverEmails`, o nepavykę – vėliau iš eilės (R34, 7 žingsnis).
 */
export async function notify(input: NotifyInput, db: Db = prisma): Promise<number> {
  const n = await db.notification.create({
    data: {
      recipientId: input.recipientId,
      type: input.type,
      text: input.text,
      link: input.link,
      emailRequired: input.emailRequired ?? false,
    },
    select: { id: true },
  });
  return n.id;
}

/** Pranešimas visiems aktyviems administratoriams. */
export async function notifyAdmins(input: Omit<NotifyInput, "recipientId">, db: Db = prisma): Promise<number[]> {
  const admins = await db.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
  const ids: number[] = [];
  for (const a of admins) ids.push(await notify({ ...input, recipientId: a.id }, db));
  return ids;
}

/** Išsiunčia privalomus dar neišsiųstus pranešimų laiškus. Klaidos neišmetamos – laiškas liks eilėje (PT5). */
export async function deliverEmails(notificationIds: number[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const t = serverT();
  const items = await prisma.notification.findMany({
    where: { id: { in: notificationIds }, emailRequired: true, emailSent: false },
    include: { recipient: { select: { email: true, name: true } } },
  });
  for (const n of items) {
    try {
      const link = n.link ? `${getConfig().APP_URL}${n.link}` : undefined;
      await getEmailSender().send({
        to: n.recipient.email,
        ...(await notificationEmailTemplate(t(`notifications.types.${n.type}`), n.recipient.name, n.text, link)),
      });
      await prisma.notification.update({ where: { id: n.id }, data: { emailSent: true } });
    } catch (e) {
      await auditError("pranešimo_laiškas", e);
    }
  }
}

// ---------- R32 pranešimų sąsaja ----------

/** Neperskaitytų pranešimų skaičius meniu ženkleliui. */
export async function unreadCount(userId: number): Promise<number> {
  return prisma.notification.count({ where: { recipientId: userId, read: false } });
}

/** Vartotojo pranešimai, naujausi viršuje. */
export async function listNotifications(userId: number, take = 100) {
  return prisma.notification.findMany({
    where: { recipientId: userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: { id: true, type: true, text: true, link: true, read: true, createdAt: true },
  });
}

/** Atidarytas pranešimas pažymimas perskaitytu (tik savas – SR3). Grąžina nuorodą arba `null`. */
export async function markRead(userId: number, notificationId: number): Promise<string | null> {
  const n = await prisma.notification.findFirst({
    where: { id: notificationId, recipientId: userId },
    select: { link: true },
  });
  if (!n) return null;
  await prisma.notification.updateMany({ where: { id: notificationId, recipientId: userId }, data: { read: true } });
  return n.link;
}

/** „Pažymėti visus kaip perskaitytus“. */
export async function markAllRead(userId: number): Promise<number> {
  const r = await prisma.notification.updateMany({ where: { recipientId: userId, read: false }, data: { read: true } });
  return r.count;
}

// ---------- R30 naujas pasiūlymas ----------

/**
 * R30: pranešimas klientams, kurių nustatymų spindulyje yra restoranas. El. laiškas – tik turintiems
 * sutikimą (R29); laiškai išsiunčiami iš eilės (R34 7 žingsnis), kad skelbimas nelauktų el. pašto.
 * Grąžina sukurtų pranešimų skaičių.
 */
export async function notifyNewOffer(
  offer: { id: number; title: string },
  restaurant: { name: string; lat: Prisma.Decimal | number; lng: Prisma.Decimal | number },
  db: Db = prisma,
): Promise<number> {
  const at = { lat: Number(restaurant.lat), lng: Number(restaurant.lng) };
  const box = boundingBox(at, NOTIFY_RADIUS_MAX);
  const candidates = await db.notificationSettings.findMany({
    where: {
      lat: { gte: box.minLat, lte: box.maxLat },
      lng: { gte: box.minLng, lte: box.maxLng },
      user: { role: "CLIENT", status: "ACTIVE" },
    },
    select: { userId: true, lat: true, lng: true, radiusKm: true, emailConsent: true },
  });
  const t = serverT();
  const rows = candidates.flatMap((s) => {
    const km = haversineKm(at, { lat: Number(s.lat), lng: Number(s.lng) });
    if (km > s.radiusKm) return [];
    return [
      {
        recipientId: s.userId,
        type: "NEW_OFFER" as const,
        text: t("notifications.text.newOffer", {
          restaurant: restaurant.name,
          title: offer.title,
          distance: formatDistance(km),
        }),
        link: `/pasiulymai/${offer.id}`,
        emailRequired: s.emailConsent,
      },
    ];
  });
  if (rows.length > 0) await db.notification.createMany({ data: rows });
  return rows.length;
}

// ---------- R34 7 žingsnis: el. laiškų eilė ----------

/**
 * Neišsiųsti laiškai (privalomi ir naujų pasiūlymų su sutikimu) siunčiami iš eilės. Jei el. pašto
 * paslauga neveikia, laiškas lieka eilėje ir bandomas kitą kartą (PT5). Grąžina išsiųstų skaičių.
 */
export async function processEmailQueue(limit = 50): Promise<number> {
  const pending = await prisma.notification.findMany({
    where: { emailRequired: true, emailSent: false },
    orderBy: { id: "asc" },
    take: limit,
    select: { id: true },
  });
  if (pending.length === 0) return 0;
  const ids = pending.map((n) => n.id);
  await deliverEmails(ids);
  return prisma.notification.count({ where: { id: { in: ids }, emailSent: true } });
}
