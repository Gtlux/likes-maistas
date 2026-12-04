"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { notify } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/server/notifications/actions";

export type NotificationItem = { id: number; title: string; text: string; time: string; read: boolean };

/** R32: pranešimų sąrašas (wfk6). Atidarius pranešimas pažymimas perskaitytu ir atidaroma jo nuoroda. */
export function NotificationList({ items }: { items: NotificationItem[] }) {
  const t = useTranslations("notificationsPage");
  const tAll = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const hasUnread = items.some((i) => !i.read);

  function open(id: number) {
    start(async () => {
      const result = await markNotificationReadAction(id);
      if (result.ok && result.data) router.push(result.data);
      else router.refresh();
    });
  }

  function markAll() {
    start(async () => {
      const result = await markAllNotificationsReadAction();
      if (result.ok) notify.success(tAll(result.message!));
      else notify.error(tAll(result.error ?? "errors.unexpected"));
      router.refresh();
    });
  }

  return (
    <div className="grid gap-3">
      <div className="flex justify-end">
        <Button type="button" variant="link" className="px-0" onClick={markAll} disabled={pending || !hasUnread}>
          {t("markAll")}
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="grid gap-3">
          {items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => open(n.id)}
                disabled={pending}
                data-testid="notification"
                data-read={n.read}
                className={cn(
                  "hover:border-primary w-full rounded-lg border-2 p-3 text-left transition-colors",
                  n.read ? "bg-background" : "bg-muted",
                )}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="font-semibold">
                    {!n.read && (
                      <>
                        <span aria-hidden>● </span>
                        <span className="sr-only">{t("unread")}: </span>
                      </>
                    )}
                    {n.title}
                  </span>
                  <span className="text-muted-foreground shrink-0 text-sm">{n.time}</span>
                </span>
                <span className="text-muted-foreground mt-1 block text-sm break-words">{n.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
