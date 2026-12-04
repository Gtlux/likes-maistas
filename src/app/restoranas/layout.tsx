import { getTranslations } from "next-intl/server";

import { SidebarLayout } from "@/components/layout/sidebar-layout";
import { prisma } from "@/lib/db";
import { notificationsLabel } from "@/components/layout/notifications-label";
import { unreadCount } from "@/server/notifications/service";
import { requireUser } from "@/server/users/session";

export default async function RestaurantLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("RESTAURANT");
  const restaurant = user.restaurantId
    ? await prisma.restaurant.findUnique({
        where: { id: user.restaurantId },
        select: { name: true, status: true, rejectionReason: true },
      })
    : null;
  const tStatus = await getTranslations("restaurantStatus");
  const t = await getTranslations("nav.restaurant");
  const items = [
    { href: "/restoranas/pasiulymai", label: t("offers") },
    { href: "/restoranas/atsiemimas", label: t("pickup") },
    { href: "/restoranas/suvestine", label: t("summary") },
    { href: "/restoranas/duomenys", label: t("details") },
    { href: "/restoranas/pranesimai", label: notificationsLabel(t("notifications"), await unreadCount(user.id)) },
    { href: "/restoranas/paskyra", label: t("account") },
  ];
  return (
    <SidebarLayout items={items} title={restaurant?.name ?? user.name}>
      {restaurant && restaurant.status !== "APPROVED" && (
        <p role="status" className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {tStatus(restaurant.status, { reason: restaurant.rejectionReason ?? "" })}
        </p>
      )}
      {children}
    </SidebarLayout>
  );
}
