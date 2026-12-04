import { getTranslations } from "next-intl/server";

import { RestaurantRegisterForm } from "./restaurant-register-form";

export async function generateMetadata() {
  const t = await getTranslations("restaurantRegistration");
  return { title: t("title") };
}

export default async function RestaurantRegisterPage() {
  const t = await getTranslations("restaurantRegistration");
  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <RestaurantRegisterForm />
    </section>
  );
}
