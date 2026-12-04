import { getTranslations } from "next-intl/server";

import { SidebarLayout } from "@/components/layout/sidebar-layout";

export default async function RestaurantLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("nav.restaurant");
  const items = [
    { href: "/restoranas/pasiulymai", label: t("offers") },
    { href: "/restoranas/atsiemimas", label: t("pickup") },
    { href: "/restoranas/suvestine", label: t("summary") },
    { href: "/restoranas/duomenys", label: t("details") },
    { href: "/restoranas/pranesimai", label: t("notifications") },
    { href: "/restoranas/paskyra", label: t("account") },
  ];
  return (
    <SidebarLayout items={items} title="">
      {children}
    </SidebarLayout>
  );
}
