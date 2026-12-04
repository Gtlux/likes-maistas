import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <main className="mx-auto max-w-md p-8 text-center">
      <p className="text-lg">{t("notFound")}</p>
      <Link href="/" className="text-primary mt-4 inline-block underline">
        {t("backHome")}
      </Link>
    </main>
  );
}
