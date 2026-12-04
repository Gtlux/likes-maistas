import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/components/auth/auth-card";
import { EmailRequestForm } from "@/components/auth/email-request-form";
import { Button } from "@/components/ui/button";
import { onRestaurantAccountVerified } from "@/server/restaurants/service";
import { verifyEmail } from "@/server/users/service";

export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const t = await getTranslations("auth.verify");
  const { result, user } = await verifyEmail(token ?? "");
  // R9: restorano registraciją administratorius mato tik patvirtinus el. paštą.
  if (user) await onRestaurantAccountVerified(user);
  return (
    <AuthCard title={t("title")}>
      <div className="grid gap-4">
        <p role="status">{t(result)}</p>
        {result === "verified" ? (
          <Button asChild>
            <Link href="/prisijungti">{t("goLogin")}</Link>
          </Button>
        ) : (
          <EmailRequestForm kind="verify" submitLabel={t("resend")} />
        )}
      </div>
    </AuthCard>
  );
}
