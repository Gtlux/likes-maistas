import Link from "next/link";

import { formatDistance } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { OfferPhoto } from "./offer-photo";
import { PickupTime } from "./pickup-time";
import { PriceTag } from "./price-tag";

export type OfferCardData = {
  id?: number;
  title: string;
  restaurantName: string;
  photoUrl: string | null;
  /** Peržiūroje laikas gali būti dar neįvestas. */
  pickupStart: Date | null;
  pickupEnd: Date | null;
  originalPrice: number;
  discountPrice: number;
  remainingQuantity: number;
  distanceKm?: number;
};

/** Pasiūlymo kortelė paieškos sąraše (wfk2) ir skelbimo peržiūroje (wf6). */
export function OfferCard({
  offer,
  href,
  highlighted,
  onHover,
}: {
  offer: OfferCardData;
  href?: string;
  highlighted?: boolean;
  onHover?: (hover: boolean) => void;
}) {
  const body = (
    <>
      <OfferPhoto url={offer.photoUrl} alt={offer.title} className="h-24 w-24 shrink-0 rounded-md sm:h-28 sm:w-28" />
      <div className="grid min-w-0 content-start gap-0.5">
        <h3 className="truncate font-semibold">{offer.title || "—"}</h3>
        <p className="text-muted-foreground truncate text-sm">{offer.restaurantName}</p>
        <p className="text-muted-foreground text-sm">
          {offer.distanceKm !== undefined && <>{formatDistance(offer.distanceKm)} · </>}
          {offer.pickupStart && offer.pickupEnd ? <PickupTime start={offer.pickupStart} end={offer.pickupEnd} /> : "—"}
        </p>
        <div className="mt-1">
          <PriceTag
            originalPrice={offer.originalPrice}
            discountPrice={offer.discountPrice}
            remaining={offer.remainingQuantity}
          />
        </div>
      </div>
    </>
  );
  const className = cn(
    "bg-card flex gap-3 rounded-lg border-2 p-3 transition-colors",
    href && "hover:border-foreground/50 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2",
    highlighted && "border-foreground/50",
  );
  if (!href) return <div className={className}>{body}</div>;
  return (
    <Link
      href={href}
      className={className}
      data-testid="offer-card"
      onMouseEnter={onHover ? () => onHover(true) : undefined}
      onMouseLeave={onHover ? () => onHover(false) : undefined}
    >
      {body}
    </Link>
  );
}
