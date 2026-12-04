import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { EMPTY_OFFER, OfferForm } from "@/components/offers/offer-form";
import { canPublish, getOwnRestaurant } from "@/server/restaurants/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** R15: naujas pasiūlymas (maketas wf6). */
export default async function NewOfferPage() {
  const user = await requireUser("RESTAURANT");
  const restaurant = await getOwnRestaurant(user);
  if (!canPublish(restaurant)) redirect("/restoranas/pasiulymai");
  const t = await getTranslations("offers");
  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("newTitle")}</h1>
      <OfferForm initial={EMPTY_OFFER} restaurantName={restaurant.name} />
    </section>
  );
}
