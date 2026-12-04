import type { NotificationType, Prisma } from "@prisma/client";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { serverT } from "@/lib/i18n-server";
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
        ...notificationEmailTemplate(t(`notifications.types.${n.type}`), n.recipient.name, n.text, link),
      });
      await prisma.notification.update({ where: { id: n.id }, data: { emailSent: true } });
    } catch (e) {
      await auditError("pranešimo_laiškas", e);
    }
  }
}
