"use client";

import "leaflet/dist/leaflet.css";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";

import { formatPrice } from "@/lib/format";

export type MapOffer = {
  id: number;
  title: string;
  restaurantName: string;
  discountPrice: number;
  lat: number;
  lng: number;
  href: string;
};

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
/** Jei per tiek laiko neįkelta nė viena plytelė – žemėlapis laikomas neveikiančiu (PT5). */
const TILE_TIMEOUT_MS = 8000;

function FitBounds({ center, offers }: { center: { lat: number; lng: number }; offers: MapOffer[] }) {
  const map = useMap();
  useEffect(() => {
    const points: [number, number][] = [
      [center.lat, center.lng],
      ...offers.map((o) => [o.lat, o.lng] as [number, number]),
    ];
    const fit = () => {
      if (points.length > 1) map.fitBounds(points, { padding: [32, 32], maxZoom: 15 });
      else map.setView(points[0], 14);
    };
    fit();
    // Paslėptas (telefone) žemėlapis neturi dydžio – parodžius pritaikoma iš naujo
    const onResize = (e: { oldSize: { x: number } }) => {
      if (e.oldSize.x === 0) fit();
    };
    map.on("resize", onResize);
    return () => {
      map.off("resize", onResize);
    };
  }, [map, center.lat, center.lng, offers]);
  return null;
}

/** Perjungus iš sąrašo į žemėlapį konteinerio dydis pasikeičia – Leaflet turi jį perskaičiuoti. */
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

/** R19: pasiūlymų žemėlapis (Leaflet + OpenStreetMap). */
export default function OffersMap({
  center,
  offers,
  highlighted,
  onFail,
}: {
  center: { lat: number; lng: number };
  offers: MapOffer[];
  highlighted: number | null;
  onFail: () => void;
}) {
  const t = useTranslations("search");
  const loaded = useRef(false);
  const errors = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={14}
      scrollWheelZoom
      className="h-full w-full rounded-lg border"
    >
      <TileLayer
        url={TILE_URL}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        eventHandlers={{
          // Laikmatis pradedamas tik kai žemėlapis matomas ir pradeda krauti plyteles
          tileloadstart: () => {
            timer.current ??= setTimeout(() => {
              if (!loaded.current) onFail();
            }, TILE_TIMEOUT_MS);
          },
          tileload: () => {
            loaded.current = true;
          },
          tileerror: () => {
            errors.current += 1;
            if (!loaded.current && errors.current >= 4) onFail();
          },
        }}
      />
      <FitBounds center={center} offers={offers} />
      <AutoResize />
      <CircleMarker
        center={[center.lat, center.lng]}
        radius={9}
        pathOptions={{ color: "#111827", weight: 3, fillColor: "#ffffff", fillOpacity: 1 }}
      >
        <Popup>{t("you")}</Popup>
      </CircleMarker>
      {offers.map((o) => (
        <CircleMarker
          key={o.id}
          center={[o.lat, o.lng]}
          radius={highlighted === o.id ? 12 : 9}
          pathOptions={{
            color: "#111827",
            weight: 2,
            fillColor: highlighted === o.id ? "#16a34a" : "#4b5563",
            fillOpacity: 0.9,
          }}
        >
          <Popup>
            <div className="grid gap-0.5">
              <strong>{o.title}</strong>
              <span>
                {o.restaurantName} · {formatPrice(o.discountPrice)}
              </span>
              <Link href={o.href} className="underline">
                {t("view")}
              </Link>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
