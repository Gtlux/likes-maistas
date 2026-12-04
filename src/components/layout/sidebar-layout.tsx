import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { NavLink } from "./nav-link";

type Item = { href: string; label: string };

/** Restorano darbuotojo ir administratoriaus išdėstymas su šoniniu meniu (IR1, maketas wf5). */
export async function SidebarLayout({
  items,
  title,
  children,
}: {
  items: Item[];
  title: string;
  children: React.ReactNode;
}) {
  const t = await getTranslations();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-muted/40 flex items-center justify-between gap-4 border-b px-4 py-3">
        <Link href="/" className="font-semibold">
          {t("app.name")}
        </Link>
        <span className="text-muted-foreground truncate text-sm">{title}</span>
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
