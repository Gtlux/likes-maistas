import { getTranslations } from "next-intl/server";

export default async function RestaurantOffersPage() {
  const t = await getTranslations("restaurant");
  return (
    <section>
      <h1 className="text-2xl font-bold">{t("offersTitle")}</h1>
      <p className="text-muted-foreground mt-4">{t("placeholder")}</p>
    </section>
  );
}
