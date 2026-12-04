import { getTranslations } from "next-intl/server";

import { RestaurantDetailsForm } from "@/components/restaurant/details-form";
import { PayoutCard } from "@/components/restaurant/payout-card";
import { getOwnRestaurant } from "@/server/restaurants/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** R12–R13: restorano duomenys (maketas wf11). */
export default async function RestaurantDetailsPage({ searchParams }: { searchParams: Promise<{ stripe?: string }> }) {
  const user = await requireUser("RESTAURANT");
  const restaurant = await getOwnRestaurant(user);
  const { stripe } = await searchParams;
  const t = await getTranslations("restaurantDetails");
  const editable = restaurant.status === "APPROVED";
  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <div className="grid content-start gap-6">
          <dl className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ["name", restaurant.name],
                ["companyCode", restaurant.companyCode],
                ["vmvtNumber", restaurant.vmvtNumber],
              ] as const
            ).map(([key, value]) => (
              <div key={key}>
                <dt className="text-muted-foreground text-sm">{t(key)}</dt>
                <dd className="font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {!editable && <p className="text-muted-foreground text-sm">{t("readOnly")}</p>}
          <RestaurantDetailsForm
            disabled={!editable}
            initial={{
              address: restaurant.address,
              phone: restaurant.phone,
              description: restaurant.description ?? "",
              openingHours: restaurant.openingHours ?? "",
              reminderTime: restaurant.reminderTime ?? "",
            }}
          />
        </div>
        <PayoutCard accountId={restaurant.payoutAccountId} disabled={!editable} stripeResult={stripe} />
      </div>
    </section>
  );
}
