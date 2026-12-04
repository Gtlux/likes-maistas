import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { NavLink } from "./nav-link";

/** Kliento viršutinis meniu (IR1, maketas wfk2). */
export async function ClientHeader() {
  const t = await getTranslations();
  const items = [
    { href: "/", label: t("nav.offers") },
    { href: "/rezervacijos", label: t("nav.myReservations") },
    { href: "/pranesimai", label: t("nav.notifications") },
    { href: "/paskyra", label: t("nav.account") },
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
        <div className="ml-auto">
          <Button asChild size="sm">
            <Link href="/prisijungti">{t("nav.login")}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
