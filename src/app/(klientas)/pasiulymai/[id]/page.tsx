import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { OfferPhoto } from "@/components/offers/offer-photo";
import { PickupTime } from "@/components/offers/pickup-time";
import { PriceTag } from "@/components/offers/price-tag";
import { ReserveBox } from "@/components/offers/reserve-box";
import { formatDateTime } from "@/lib/format";
import { formatDistance, haversineKm } from "@/lib/geo";
import { parseSearchParams, searchQuery, type RawSearchParams } from "@/lib/search-params";
import { parseAllergens } from "@/lib/validation/offers";
import { getPublicOffer, isReservable } from "@/server/offers/service";
import { getCurrentUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** Pasiūlymo informacija (maketas wfk3). Matoma ir svečiams. */
export default async function OfferPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const offer = await getPublicOffer(id);
  if (!offer) notFound();
  const search = parseSearchParams(await searchParams);
  const query = searchQuery(search);
  const user = await getCurrentUser();
  const t = await getTranslations("offerPage");
  const tAll = await getTranslations("allergens");
  const tStatus = await getTranslations("status.offer");

  const restaurant = { lat: Number(offer.restaurant.lat), lng: Number(offer.restaurant.lng) };
  const distance =
    search.lat !== undefined && search.lng !== undefined
      ? haversineKm({ lat: search.lat, lng: search.lng }, restaurant)
      : null;
  const mapHref = `https://www.openstreetmap.org/?mlat=${restaurant.lat}&mlon=${restaurant.lng}#map=17/${restaurant.lat}/${restaurant.lng}`;
  const allergens = parseAllergens(offer.allergens);
  const reservable = isReservable(offer);
  const banned = !!user?.reservationBannedUntil && user.reservationBannedUntil > new Date();
  const tRes = await getTranslations("reservations");
  const self = `/pasiulymai/${offer.id}${query ? `?${query}` : ""}`;

  return (
    <article className="grid gap-4">
      <Link href={query ? `/?${query}` : "/"} className="text-muted-foreground text-sm hover:underline">
        {t("back")}
      </Link>
      <div className="grid gap-6 md:grid-cols-2">
        <OfferPhoto url={offer.photoUrl} alt={offer.title} className="aspect-[4/3] w-full rounded-lg border" />
        <div className="grid content-start gap-3">
          <h1 className="text-3xl font-bold break-words">{offer.title}</h1>
          <p className="text-muted-foreground">
            {offer.restaurant.name} · {offer.restaurant.address}
            {distance !== null && <> · {formatDistance(distance)}</>} ·{" "}
            <a href={mapHref} target="_blank" rel="noopener noreferrer" className="underline">
              {t("showOnMap")}
            </a>
          </p>
          <p className="whitespace-pre-line">{offer.description}</p>
          <p>
            <strong>{t("allergens")}</strong> {allergens.map((a) => tAll(a).toLowerCase()).join(", ")}
          </p>
          <p>
            <strong>{t("pickup")}</strong> <PickupTime start={offer.pickupStart} end={offer.pickupEnd} />
          </p>
          <PriceTag
            size="lg"
            originalPrice={Number(offer.originalPrice)}
            discountPrice={Number(offer.discountPrice)}
            remaining={offer.remainingQuantity}
          />
          {reservable && banned ? (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              {tRes("bannedUntil", { date: formatDateTime(user!.reservationBannedUntil!) })}
            </p>
          ) : reservable ? (
            <ReserveBox
              offerId={offer.id}
              price={Number(offer.discountPrice)}
              max={offer.remainingQuantity}
              mode={!user ? "guest" : user.role === "CLIENT" ? "client" : "other"}
              loginHref={`/prisijungti?next=${encodeURIComponent(self)}`}
            />
          ) : (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              {t("unavailable", { status: tStatus(offer.status).toLowerCase() })}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
