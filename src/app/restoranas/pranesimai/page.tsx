import { NotificationsPage } from "@/components/notifications/notifications-page";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

export default async function RestaurantNotificationsPage() {
  return <NotificationsPage user={await requireUser("RESTAURANT")} />;
}
