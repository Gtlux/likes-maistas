import { getTranslations } from "next-intl/server";
import { LogOutIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LogoutForm } from "./logout-form";

export async function LogoutButton() {
  const t = await getTranslations("nav");
  return (
    <LogoutForm>
      <Button type="submit" variant="ghost" size="sm">
        <LogOutIcon />
        {t("logout")}
      </Button>
    </LogoutForm>
  );
}
