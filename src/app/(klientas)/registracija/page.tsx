import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "./register-form";

export async function generateMetadata() {
  const t = await getTranslations("auth.register");
  return { title: t("title") };
}

export default async function RegisterPage() {
  const t = await getTranslations("auth.register");
  return (
    <AuthCard title={t("title")} wide>
      <RegisterForm />
      <p className="mt-6 border-t pt-4 text-center text-sm">
        {t("restaurantQuestion")}{" "}
        <Link href="/registracija/restoranas" className="underline">
          {t("registerRestaurant")}
        </Link>
      </p>
    </AuthCard>
  );
}
