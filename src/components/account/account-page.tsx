import type { User } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NotificationSettingsForm } from "@/components/notifications/settings-form";
import { getNotificationSettings } from "@/server/notifications/settings";
import { AccountForm } from "./account-form";
import { DeleteAccount } from "./delete-account";

/** Paskyros langas visoms rolėms; ištrinti paskyrą gali tik klientas (R6). */
export async function AccountPage({ user }: { user: User }) {
  const t = await getTranslations("account");
  const tSettings = await getTranslations("settings");
  // R33: pranešimų nustatymai – tik klientui
  const settings = user.role === "CLIENT" ? await getNotificationSettings(user) : null;
  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>
              <h2>{t("details")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            <AccountForm
              initial={{ name: user.name, email: user.email, phone: user.phone ?? "" }}
              nameLabel={user.role === "RESTAURANT" ? t("profileName") : undefined}
            />
            {user.role === "CLIENT" && <DeleteAccount />}
          </CardContent>
        </Card>
        {settings && (
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{tSettings("title")}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <NotificationSettingsForm initial={settings} />
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
