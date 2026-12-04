import { getTranslations } from "next-intl/server";

import { SidebarLayout } from "@/components/layout/sidebar-layout";
import { withCountBadge } from "@/components/layout/count-badge";
import { countFailedRefunds } from "@/server/admin/refunds";
import { unreadCount } from "@/server/notifications/service";
import { requireUser } from "@/server/users/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("ADMIN");
  const t = await getTranslations("nav.admin");
  const unread = await unreadCount(user.id);
  const items = [
    { href: "/admin/restoranai", label: t("restaurants") },
    { href: "/admin/pasiulymai", label: t("offers") },
    { href: "/admin/vartotojai", label: t("users") },
    { href: "/admin/grazinimai", label: withCountBadge(t("refunds"), await countFailedRefunds()) },
    { href: "/admin/pranesimai", label: withCountBadge(t("notifications"), unread) },
    { href: "/admin/paskyra", label: t("account") },
  ];
  const tAdmin = await getTranslations("admin");
  return (
    <SidebarLayout
      items={items}
      title={`${tAdmin("title")} · ${user.name}`}
      notifications={{ href: "/admin/pranesimai", count: unread }}
    >
      {children}
    </SidebarLayout>
  );
}
