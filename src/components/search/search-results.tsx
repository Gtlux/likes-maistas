"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { List, Map as MapIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { OfferCard } from "@/components/offers/offer-card";
import { cn } from "@/lib/utils";
import type { MapOffer } from "./offers-map";

export type SearchItem = MapOffer & {
  photoUrl: string | null;
  remainingQuantity: number;
  originalPrice: number;
  pickupStart: Date;
  pickupEnd: Date;
  distanceKm: number;
};

// Leaflet veikia tik naršyklėje
const OffersMap = dynamic(() => import("./offers-map"), {
  ssr: false,
  loading: () => <MapPlaceholder />,
});

function MapPlaceholder() {
  const t = useTranslations("search");
  return (
    <div className="bg-muted text-muted-foreground flex h-full min-h-80 items-center justify-center rounded-lg text-sm">
      {t("mapLoading")}
    </div>
  );
}

/** Sąrašas ir žemėlapis (IR6). Telefone perjungiama, kompiuteryje rodomi greta. Žemėlapiui neveikiant – tik sąrašas (PT5). */
export function SearchResults({ center, items }: { center: { lat: number; lng: number }; items: SearchItem[] }) {
  const t = useTranslations("search");
  const [view, setView] = useState<"list" | "map">("list");
  const [mapFailed, setMapFailed] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const onMapFail = useCallback(() => setMapFailed(true), []);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium" role="status">
          {t("found", { count: items.length })}
          <span className="text-muted-foreground font-normal"> · {t("sortedByDistance")}</span>
        </p>
        {!mapFailed && (
          <div role="group" aria-label={t("viewLabel")} className="flex rounded-md border p-0.5 lg:hidden">
            {(["list", "map"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "flex items-center gap-1.5 rounded px-3 py-1 text-sm",
                  view === v ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                )}
              >
                {v === "list" ? <List className="size-4" aria-hidden /> : <MapIcon className="size-4" aria-hidden />}
                {t(v)}
              </button>
            ))}
          </div>
        )}
      </div>
      {mapFailed && (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {t("mapUnavailable")}
        </p>
      )}
      <div className={cn("grid gap-4", !mapFailed && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]")}>
        <div className={cn("grid content-start gap-3", view === "map" && !mapFailed && "hidden lg:grid")}>
          {items.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border p-6 text-center">{t("empty")}</p>
          ) : (
            <ul className="grid gap-3">
              {items.map((item) => (
                <li key={item.id}>
                  <OfferCard
                    offer={item}
                    href={item.href}
                    highlighted={hovered === item.id}
                    onHover={(h) => setHovered(h ? item.id : null)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        {!mapFailed && (
          <div
            className={cn(
              "h-[70dvh] min-h-80 lg:sticky lg:top-4 lg:h-[calc(100dvh-8rem)]",
              view === "list" && "hidden lg:block",
            )}
            data-testid="offers-map"
          >
            <OffersMap center={center} offers={items} highlighted={hovered} onFail={onMapFail} />
          </div>
        )}
      </div>
    </div>
  );
}
