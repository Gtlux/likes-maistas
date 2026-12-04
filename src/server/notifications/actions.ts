"use server";

import { revalidatePath } from "next/cache";

import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { requireUser } from "@/server/users/session";
import * as notifications from "./service";
import { updateNotificationSettings, type NotificationSettingsView } from "./settings";

export async function markNotificationReadAction(notificationId: number): Promise<ActionResult<string | null>> {
  const user = await requireUser();
  return runAction("pranešimo_perskaitymas", async () => {
    const link = await notifications.markRead(user.id, notificationId);
    revalidatePath("/", "layout");
    return { ok: true, data: link };
  });
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const user = await requireUser();
  return runAction("pranešimų_perskaitymas", async () => {
    await notifications.markAllRead(user.id);
    revalidatePath("/", "layout");
    return { ok: true, message: "notificationsPage.allRead" };
  });
}

export async function updateNotificationSettingsAction(
  input: unknown,
): Promise<ActionResult<NotificationSettingsView>> {
  const user = await requireUser("CLIENT");
  return runAction("pranešimų_nustatymai", async () => {
    const data = await updateNotificationSettings(user, input);
    revalidatePath("/paskyra");
    return { ok: true, data, message: "settings.saved" };
  });
}
