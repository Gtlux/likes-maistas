import { getTranslations } from "next-intl/server";
import { LogOutIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { logoutAction } from "@/server/users/actions";

export async function LogoutButton() {
  const t = await getTranslations("nav");
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="ghost" size="sm">
        <LogOutIcon />
        {t("logout")}
      </Button>
    </form>
  );
}
