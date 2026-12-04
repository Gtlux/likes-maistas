import { NotificationsPage } from "@/components/notifications/notifications-page";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  return <NotificationsPage user={await requireUser("ADMIN")} />;
}
