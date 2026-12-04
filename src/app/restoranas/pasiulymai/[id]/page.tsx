import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { OfferForm } from "@/components/offers/offer-form";
import { dateToLocalInput } from "@/lib/format";
import { parseAllergens } from "@/lib/validation/offers";
import { EDITABLE_STATUSES, getOwnOffer } from "@/server/offers/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

const decimal = (v: { toString(): string }) => Number(v.toString()).toFixed(2).replace(".", ",");

/** R16: pasiūlymo redagavimas. */
export default async function EditOfferPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("RESTAURANT");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const data = await getOwnOffer(user, id);
  if (!data) notFound();
  const { offer, restaurant, reserved } = data;
  if (!EDITABLE_STATUSES.includes(offer.status)) redirect("/restoranas/pasiulymai");
  const t = await getTranslations("offers");
  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("editTitle")}</h1>
      <OfferForm
        offerId={offer.id}
        restaurantName={restaurant.name}
        reserved={reserved}
        initial={{
          title: offer.title,
          description: offer.description,
          allergens: parseAllergens(offer.allergens),
          quantity: String(offer.quantity),
          originalPrice: decimal(offer.originalPrice),
          discountPrice: decimal(offer.discountPrice),
          pickupStart: dateToLocalInput(offer.pickupStart),
          pickupEnd: dateToLocalInput(offer.pickupEnd),
          photoUrl: offer.photoUrl ?? "",
        }}
      />
    </section>
  );
}
