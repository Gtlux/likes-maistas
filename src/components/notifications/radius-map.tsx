"use client";

import "leaflet/dist/leaflet.css";

import { useEffect } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, useMap } from "react-leaflet";

function Fit({ lat, lng, radiusKm }: { lat: number; lng: number; radiusKm: number }) {
  const map = useMap();
  useEffect(() => {
    const dLat = radiusKm / 111;
    const dLng = radiusKm / (111 * Math.cos((lat * Math.PI) / 180) || 1);
    map.fitBounds(
      [
        [lat - dLat, lng - dLng],
        [lat + dLat, lng + dLng],
      ],
      { padding: [8, 8], animate: false },
    );
  }, [map, lat, lng, radiusKm]);
  return null;
}

/** R33: pranešimų spindulio peržiūra (wfk6). Jei plytelės nepasiekiamos, lieka matomas apskritimas. */
export default function RadiusMap({ lat, lng, radiusKm }: { lat: number; lng: number; radiusKm: number }) {
  return (
    <MapContainer center={[lat, lng]} zoom={12} scrollWheelZoom={false} className="h-full w-full rounded-lg border">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <Fit lat={lat} lng={lng} radiusKm={radiusKm} />
      <Circle
        center={[lat, lng]}
        radius={radiusKm * 1000}
        pathOptions={{ color: "#16a34a", weight: 2, dashArray: "6 6", fillOpacity: 0.1 }}
      />
      <CircleMarker
        center={[lat, lng]}
        radius={7}
        pathOptions={{ color: "#111827", weight: 3, fillColor: "#fff", fillOpacity: 1 }}
      />
    </MapContainer>
  );
}
