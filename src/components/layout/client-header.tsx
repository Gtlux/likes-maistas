import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { UserIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { roleHome } from "@/lib/route-access";
import { unreadCount } from "@/server/notifications/service";
import { getCurrentUser } from "@/server/users/session";
import { LogoutButton } from "./logout-button";
import { notificationsLabel } from "./notifications-label";
import { NavLink } from "./nav-link";

/** Kliento viršutinis meniu (IR1, maketai wfk1, wfk2). Svečiui – tik „Pasiūlymai“. */
export async function ClientHeader() {
  const t = await getTranslations();
  const user = await getCurrentUser();
  const unread = user?.role === "CLIENT" ? await unreadCount(user.id) : 0;
  const items =
    user?.role === "CLIENT"
      ? [
          { href: "/", label: t("nav.offers") },
          { href: "/rezervacijos", label: t("nav.myReservations") },
          { href: "/pranesimai", label: notificationsLabel(t("nav.notifications"), unread) },
          { href: "/paskyra", label: t("nav.account") },
        ]
      : [
          { href: "/", label: t("nav.offers") },
          ...(user ? [{ href: roleHome(user.role), label: t("nav.myPanel") }] : []),
        ];
  return (
    <header className="bg-muted/40 border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="font-semibold">
          {t("app.name")}
        </Link>
        <nav aria-label={t("nav.mainMenu")} className="order-3 flex w-full flex-wrap gap-1 md:order-none md:w-auto">
          {items.map((i) => (
            <NavLink key={i.href} href={i.href} variant="top">
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <span className="text-muted-foreground flex max-w-40 items-center gap-1 truncate text-sm">
                <UserIcon className="size-4 shrink-0" />
                <span className="truncate">{user.name}</span>
              </span>
              <LogoutButton />
            </>
          ) : (
            <>
              <Button asChild size="sm" variant="outline">
                <Link href="/prisijungti">{t("nav.login")}</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/registracija">{t("nav.register")}</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
