import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/components/auth/auth-card";
import { EmailRequestForm } from "@/components/auth/email-request-form";
import { NewPasswordForm } from "./new-password-form";

export async function generateMetadata() {
  const t = await getTranslations("auth.reset");
  return { title: t("title") };
}

/** R4: be žetono – el. pašto forma, su žetonu – naujo slaptažodžio forma. */
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const t = await getTranslations("auth.reset");
  return (
    <AuthCard title={token ? t("newTitle") : t("title")}>
      {token ? (
        <NewPasswordForm token={token} />
      ) : (
        <div className="grid gap-4">
          <p className="text-muted-foreground text-sm">{t("intro")}</p>
          <EmailRequestForm kind="reset" submitLabel={t("submit")} />
        </div>
      )}
      <Link href="/prisijungti" className="text-muted-foreground mt-4 block text-center text-sm hover:underline">
        {t("backLogin")}
      </Link>
    </AuthCard>
  );
}
