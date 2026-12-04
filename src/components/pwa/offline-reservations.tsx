"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { formatDate, formatTime } from "@/lib/format";
import {
  loadOfflineReservations,
  saveOfflineReservations,
  type OfflineReservation,
  type OfflineSnapshot,
} from "@/lib/offline-store";

/** „Mano rezervacijose“: įrašo apmokėtų rezervacijų kodus, kad jie būtų matomi be interneto. */
export function SaveOfflineReservations({ items }: { items: OfflineReservation[] }) {
  useEffect(() => saveOfflineReservations(items), [items]);
  return null;
}

/** `/offline` puslapyje: paskutinė išsaugota apmokėtų rezervacijų kopija su kodais. */
export function SavedReservations() {
  const t = useTranslations("pwa");
  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null | undefined>(undefined);
  useEffect(() => setSnapshot(loadOfflineReservations()), []);
  if (snapshot === undefined) return null;
  if (!snapshot || snapshot.items.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("savedEmpty")}</p>;
  }
  const saved = new Date(snapshot.savedAt);
  return (
    <section aria-labelledby="issaugotos" className="grid gap-3 text-left">
      <h2 id="issaugotos" className="text-lg font-semibold">
        {t("savedTitle")}
      </h2>
      <p className="text-muted-foreground text-sm">
        {t("savedHint", { date: formatDate(saved), time: formatTime(saved) })}
      </p>
      <ul className="grid gap-3">
        {snapshot.items.map((r) => (
          <li key={r.id} className="rounded-lg border p-3" data-testid="offline-reservation">
            <p className="font-semibold">{r.title}</p>
            <p className="text-muted-foreground text-sm">
              {r.restaurant}, {r.address}
            </p>
            <p className="text-sm">
              {t("pickup")}: {r.pickup}
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tracking-[0.3em]" aria-label={`${t("code")} ${r.code}`}>
              {r.code}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
