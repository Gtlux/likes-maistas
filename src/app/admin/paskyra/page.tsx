import { AccountPage } from "@/components/account/account-page";
import { requireUser } from "@/server/users/session";

export default async function AdminAccountPage() {
  return <AccountPage user={await requireUser("ADMIN")} />;
}
