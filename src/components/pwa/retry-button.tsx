"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export function RetryButton() {
  const t = useTranslations("pwa");
  return (
    <Button type="button" onClick={() => window.location.reload()}>
      {t("retry")}
    </Button>
  );
}
