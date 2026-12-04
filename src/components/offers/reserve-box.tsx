"use client";

import { useState } from "react";
import Link from "next/link";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";

/**
 * Rezervavimo blokas (maketas wfk3). Svečias nukreipiamas prisijungti (TS16);
 * pats rezervavimas ir apmokėjimas įjungiami 5 etape.
 */
export function ReserveBox({
  price,
  max,
  mode,
  loginHref,
}: {
  price: number;
  max: number;
  mode: "guest" | "client" | "other";
  loginHref: string;
}) {
  const t = useTranslations("offerPage");
  const [quantity, setQuantity] = useState(1);
  return (
    <div className="grid gap-3 rounded-lg border-2 p-4">
      {mode !== "other" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-semibold" id="quantity-label">
              {t("quantity")}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t("decrease")}
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              <Minus />
            </Button>
            <output aria-labelledby="quantity-label" aria-live="polite" className="w-6 text-center font-semibold">
              {quantity}
            </output>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t("increase")}
              disabled={quantity >= max}
              onClick={() => setQuantity((q) => Math.min(max, q + 1))}
            >
              <Plus />
            </Button>
          </div>
          <span className="font-semibold">{t("total", { total: formatPrice(price * quantity) })}</span>
        </div>
      )}
      {mode === "guest" && (
        <Button asChild size="lg">
          <Link href={loginHref}>{t("reserve")}</Link>
        </Button>
      )}
      {mode === "client" && (
        <Button type="button" size="lg" disabled>
          {t("reserve")}
        </Button>
      )}
      <p className="text-muted-foreground text-sm">
        {mode === "guest" ? t("loginToReserve") : mode === "client" ? t("reserveSoon") : t("onlyClients")}
      </p>
      {mode !== "other" && <p className="text-muted-foreground text-sm">{t("reserveHint")}</p>}
    </div>
  );
}
