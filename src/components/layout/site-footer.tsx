import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { InstallButton } from "@/components/pwa/install-button";

export async function SiteFooter() {
  const t = await getTranslations("footer");
  return (
    <footer className="text-muted-foreground border-t px-4 py-4 text-xs">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1">
        <Link href="/taisykles" className="hover:underline">
          {t("terms")}
        </Link>
        <Link href="/privatumas" className="hover:underline">
          {t("privacy")}
        </Link>
        <div className="ms-auto">
          <InstallButton />
        </div>
      </div>
    </footer>
  );
}
