import { getTranslations } from "next-intl/server";

export default async function AdminRestaurantsPage() {
  const t = await getTranslations();
  return (
    <section>
      <h1 className="text-2xl font-bold">{t("nav.admin.restaurants")}</h1>
      <p className="text-muted-foreground mt-4">{t("admin.placeholder")}</p>
    </section>
  );
}
