import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WifiOff } from "lucide-react";

import { SavedReservations } from "@/components/pwa/offline-reservations";
import { RetryButton } from "@/components/pwa/retry-button";

// Statinis puslapis: service worker jį išsaugo iš anksto ir rodo, kai nėra ryšio (9 etapas)
export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pwa");
  return { title: t("offlineTitle"), robots: { index: false } };
}

/** Puslapis be interneto. Be vartotojo duomenų serveryje – kodai imami iš naršyklės saugyklos. */
export default async function OfflinePage() {
  const t = await getTranslations();
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-4 py-10 text-center">
      <p className="font-semibold">{t("app.name")}</p>
      <WifiOff className="text-muted-foreground mx-auto size-12" aria-hidden />
      <h1 className="text-2xl font-bold">{t("pwa.offlineTitle")}</h1>
      <p className="text-muted-foreground">{t("pwa.offlineText")}</p>
      <div>
        <RetryButton />
      </div>
      <SavedReservations />
    </main>
  );
}
