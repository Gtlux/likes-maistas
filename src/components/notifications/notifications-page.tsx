import type { User } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import { formatDate, formatTime, relativeDay } from "@/lib/format";
import { listNotifications } from "@/server/notifications/service";
import { NotificationList } from "./notification-list";

/** Pranešimų langas visoms rolėms (R32, maketas wfk6). Šiandienos pranešimams rodomas laikas, kitiems – data. */
export async function NotificationsPage({ user }: { user: User }) {
  const t = await getTranslations("notificationsPage");
  const tTypes = await getTranslations("notifications.types");
  const now = new Date();
  const items = (await listNotifications(user.id)).map((n) => ({
    id: n.id,
    title: tTypes(n.type),
    text: n.text,
    time: relativeDay(n.createdAt, now) === "today" ? formatTime(n.createdAt) : formatDate(n.createdAt),
    read: n.read,
  }));
  return (
    <section className="grid gap-2">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <NotificationList items={items} />
    </section>
  );
}
