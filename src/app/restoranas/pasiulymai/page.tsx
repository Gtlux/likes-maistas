import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { CancelOfferButton } from "@/components/offers/cancel-offer";
import { OfferPhoto } from "@/components/offers/offer-photo";
import { PickupTime } from "@/components/offers/pickup-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { OFFER_STATUS_SLUGS, offerStatusFromSlug } from "@/lib/offer-status";
import { cn } from "@/lib/utils";
import { canPublish, getOwnRestaurant } from "@/server/restaurants/service";
import { cancelImpacts, EDITABLE_STATUSES, listOwnOffers } from "@/server/offers/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** Darbuotojo pasiūlymų sąrašas (maketas wf5). */
export default async function RestaurantOffersPage({ searchParams }: { searchParams: Promise<{ busena?: string }> }) {
  const user = await requireUser("RESTAURANT");
  const restaurant = await getOwnRestaurant(user);
  const status = offerStatusFromSlug((await searchParams).busena);
  const offers = await listOwnOffers(user, status);
  const impacts = await cancelImpacts(offers.filter((o) => EDITABLE_STATUSES.includes(o.status)).map((o) => o.id));
  const t = await getTranslations("offers");
  const tStatus = await getTranslations("status.offer");
  const publishable = canPublish(restaurant);
  const filters = [
    { key: "all", href: "/restoranas/pasiulymai", active: !status },
    ...(Object.entries(OFFER_STATUS_SLUGS) as [keyof typeof OFFER_STATUS_SLUGS, string][]).map(([s, slug]) => ({
      key: s,
      href: `/restoranas/pasiulymai?busena=${slug}`,
      active: status === s,
    })),
  ];

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("listTitle")}</h1>
        {publishable && (
          <Button asChild>
            <Link href="/restoranas/pasiulymai/naujas">{t("new")}</Link>
          </Button>
        )}
      </div>
      {!publishable && restaurant.status === "APPROVED" && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {t("cannotPublish")}{" "}
          <Link href="/restoranas/duomenys" className="font-medium underline">
            {t("cannotPublishLink")}
          </Link>
        </p>
      )}
      <nav aria-label={t("filterLabel")} className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={f.href}
            aria-current={f.active ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              f.active ? "bg-primary text-primary-foreground border-primary" : "bg-muted hover:bg-accent",
            )}
          >
            {t(`filters.${f.key}`)}
          </Link>
        ))}
      </nav>
      {offers.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-muted text-left">
              <tr>
                {(["photo", "title", "remaining", "price", "pickup", "reservations", "status", "actions"] as const).map(
                  (c) => (
                    <th key={c} scope="col" className="px-3 py-2 font-semibold">
                      {t(`columns.${c}`)}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => {
                const editable = EDITABLE_STATUSES.includes(o.status);
                const impact = impacts.get(o.id);
                return (
                  <tr key={o.id} className="border-t align-middle" data-testid="offer-row">
                    <td className="px-3 py-2">
                      <OfferPhoto url={o.photoUrl} alt={o.title} className="h-12 w-16 rounded" />
                    </td>
                    <td className="px-3 py-2 font-semibold">{o.title}</td>
                    <td className="px-3 py-2 tabular-nums">
                      {o.remainingQuantity} / {o.quantity}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{formatPrice(o.discountPrice)}</td>
                    <td className="px-3 py-2">
                      <PickupTime start={o.pickupStart} end={o.pickupEnd} />
                    </td>
                    <td className="px-3 py-2 tabular-nums">{o.reservationCount}</td>
                    <td className="px-3 py-2">
                      <Badge variant="outline">{tStatus(o.status)}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      {editable ? (
                        <div className="flex gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/restoranas/pasiulymai/${o.id}`}>{t("edit")}</Link>
                          </Button>
                          <CancelOfferButton
                            offerId={o.id}
                            title={o.title}
                            paid={impact?.paid ?? 0}
                            pendingPayment={impact?.pendingPayment ?? 0}
                          />
                        </div>
                      ) : (
                        <span aria-hidden>–</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
