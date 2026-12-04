"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed, Search } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { formatPrice } from "@/lib/format";
import { searchQuery } from "@/lib/search-params";
import { RADII_KM, type SearchParams } from "@/lib/validation/offers";

const PRICES = [2, 3, 5, 10];

/**
 * R19 filtrai: vieta (adresas arba naršyklės vieta), spindulys, kaina, atsiėmimo laikas.
 * Veikia ir be JavaScript – tai įprasta GET forma.
 */
export function SearchFilters({ params }: { params: SearchParams }) {
  const t = useTranslations("search");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const usingCoords = params.lat !== undefined && params.lng !== undefined;

  function go(next: SearchParams) {
    const q = searchQuery(next);
    startTransition(() => router.push(q ? `/?${q}` : "/"));
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const address = String(f.get("adresas") ?? "").trim();
    const keepCoords = usingCoords && address === "";
    go({
      lat: keepCoords ? params.lat : undefined,
      lng: keepCoords ? params.lng : undefined,
      address: address || undefined,
      radius: Number(f.get("spindulys")) || 3,
      maxPrice: Number(f.get("kaina")) || undefined,
      pickup: f.get("laikas") === "siandien" ? "today" : f.get("laikas") === "rytoj" ? "tomorrow" : "any",
    });
  }

  function locate(form: HTMLFormElement | null) {
    if (!navigator.geolocation) return setLocationError(true);
    setLocating(true);
    setLocationError(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const f = form ? new FormData(form) : null;
        go({
          ...params,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          address: undefined,
          radius: Number(f?.get("spindulys")) || params.radius,
        });
      },
      () => {
        setLocating(false);
        setLocationError(true);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <form
      method="get"
      action="/"
      onSubmit={onSubmit}
      role="search"
      className="grid gap-3 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] md:items-end"
      aria-busy={pending}
    >
      <div className="grid gap-1.5">
        <label htmlFor="adresas" className="text-sm font-medium">
          {t("addressLabel")}
        </label>
        <div className="flex gap-2">
          <Input
            id="adresas"
            name="adresas"
            type="search"
            defaultValue={params.address ?? ""}
            placeholder={usingCoords ? t("myLocation") : t("address")}
            autoComplete="street-address"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            title={t("myLocation")}
            aria-label={t("myLocation")}
            disabled={locating}
            onClick={(e) => locate(e.currentTarget.form)}
          >
            <LocateFixed />
          </Button>
        </div>
      </div>
      {usingCoords && (
        <>
          <input type="hidden" name="lat" value={params.lat} />
          <input type="hidden" name="lng" value={params.lng} />
        </>
      )}
      <div className="grid gap-1.5">
        <label htmlFor="spindulys" className="text-sm font-medium">
          {t("radius")}
        </label>
        <NativeSelect id="spindulys" name="spindulys" defaultValue={String(params.radius)}>
          {RADII_KM.map((r) => (
            <option key={r} value={r}>
              {t("radiusValue", { km: r })}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="kaina" className="text-sm font-medium">
          {t("maxPrice")}
        </label>
        <NativeSelect id="kaina" name="kaina" defaultValue={params.maxPrice ? String(params.maxPrice) : ""}>
          <option value="">{t("anyPrice")}</option>
          {[...new Set([...PRICES, ...(params.maxPrice ? [params.maxPrice] : [])])]
            .sort((a, b) => a - b)
            .map((p) => (
              <option key={p} value={p}>
                {t("priceValue", { price: formatPrice(p) })}
              </option>
            ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="laikas" className="text-sm font-medium">
          {t("pickup")}
        </label>
        <NativeSelect
          id="laikas"
          name="laikas"
          defaultValue={params.pickup === "today" ? "siandien" : params.pickup === "tomorrow" ? "rytoj" : ""}
        >
          <option value="">{t("pickupAny")}</option>
          <option value="siandien">{t("pickupToday")}</option>
          <option value="rytoj">{t("pickupTomorrow")}</option>
        </NativeSelect>
      </div>
      <Button type="submit" disabled={pending}>
        <Search />
        {t("search")}
      </Button>
      {(locating || locationError) && (
        <p role="status" className="text-muted-foreground text-sm md:col-span-5">
          {locating ? t("locating") : t("locationDenied")}
        </p>
      )}
    </form>
  );
}
