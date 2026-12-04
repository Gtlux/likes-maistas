import { getTranslations } from "next-intl/server";

import { SidebarLayout } from "@/components/layout/sidebar-layout";
import { prisma } from "@/lib/db";
import { requireUser } from "@/server/users/session";

export default async function RestaurantLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("RESTAURANT");
  const restaurant = user.restaurantId
    ? await prisma.restaurant.findUnique({ where: { id: user.restaurantId }, select: { name: true } })
    : null;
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
    <SidebarLayout items={items} title={restaurant?.name ?? user.name}>
      {children}
    </SidebarLayout>
  );
}
