import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { InstallButton } from "@/components/pwa/install-button";

import { withCountBadge } from "./count-badge";
import { LogoutButton } from "./logout-button";
import { NavLink } from "./nav-link";

type Item = { href: string; label: React.ReactNode };

/**
 * Restorano darbuotojo ir administratoriaus išdėstymas su šoniniu meniu (IR1, maketas wf5).
 * Viršutinėje juostoje – nuoroda „Pranešimai (n)“ ir vardas, kaip maketuose wf5–wf12.
 */
export async function SidebarLayout({
  items,
  title,
  notifications,
  children,
}: {
  items: Item[];
  title: string;
  notifications: { href: string; count: number };
  children: React.ReactNode;
}) {
  const t = await getTranslations();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-muted/40 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b px-4 py-2">
        <Link href="/" className="font-semibold">
          {t("app.name")}
        </Link>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          <Link
            href={notifications.href}
            className="hover:bg-muted rounded-md px-2 py-1 text-sm whitespace-nowrap"
            data-testid="top-notifications"
          >
            {withCountBadge(t("nav.notifications"), notifications.count)}
          </Link>
          <span className="text-muted-foreground max-w-full truncate text-sm">{title}</span>
          <InstallButton />
          <LogoutButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <nav
          aria-label={t("nav.sideMenu")}
          className="flex flex-wrap gap-1 border-b p-2 md:w-60 md:flex-col md:flex-nowrap md:border-r md:border-b-0 md:p-4"
        >
          {items.map((i) => (
            <NavLink key={i.href} href={i.href} variant="side">
              {i.label}
            </NavLink>
          ))}
        </nav>
        <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
