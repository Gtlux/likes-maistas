import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  const t = await getTranslations("auth.login");
  return { title: t("title") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const t = await getTranslations("auth.login");
  return (
    <AuthCard title={t("title")}>
      <LoginForm next={next} />
      <div className="mt-6 grid gap-2 border-t pt-4 text-center text-sm">
        <p>
          {t("noAccount")}{" "}
          <Link href="/registracija" className="underline">
            {t("registerClient")}
          </Link>{" "}
          ·{" "}
          <Link href="/registracija/restoranas" className="underline">
            {t("registerRestaurant")}
          </Link>
        </p>
        <Link href="/" className="text-muted-foreground hover:underline">
          {t("guest")}
        </Link>
      </div>
    </AuthCard>
  );
}
