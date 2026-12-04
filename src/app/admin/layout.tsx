import { getTranslations } from "next-intl/server";

import { SidebarLayout } from "@/components/layout/sidebar-layout";
import { requireUser } from "@/server/users/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("ADMIN");
  const t = await getTranslations("nav.admin");
  const items = [
    { href: "/admin/restoranai", label: t("restaurants") },
    { href: "/admin/pasiulymai", label: t("offers") },
    { href: "/admin/vartotojai", label: t("users") },
    { href: "/admin/pranesimai", label: t("notifications") },
    { href: "/admin/paskyra", label: t("account") },
  ];
  const tAdmin = await getTranslations("admin");
  return (
    <SidebarLayout items={items} title={`${tAdmin("title")} · ${user.name}`}>
      {children}
    </SidebarLayout>
  );
}
