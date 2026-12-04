import type { OfferStatus } from "@prisma/client";

/** Būsenos filtras URL'e (`?busena=aktyvus`) – lietuviški pavadinimai be diakritikų. */
export const OFFER_STATUS_SLUGS: Record<OfferStatus, string> = {
  ACTIVE: "aktyvus",
  SOLD_OUT: "isparduotas",
  CLOSED: "uzdarytas",
  CANCELLED: "atsauktas",
  REMOVED: "pasalintas",
};

export function offerStatusFromSlug(slug: string | undefined): OfferStatus | undefined {
  return (Object.entries(OFFER_STATUS_SLUGS) as [OfferStatus, string][]).find(([, s]) => s === slug)?.[0];
}
