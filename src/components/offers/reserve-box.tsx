"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { notify } from "@/lib/toast";
import { reserveAction } from "@/server/reservations/actions";

/**
 * Rezervavimo blokas (maketas wfk3). Svečias nukreipiamas prisijungti (TS16), klientas – į apmokėjimo langą (R20).
 */
export function ReserveBox({
  offerId,
  price,
  max,
  mode,
  loginHref,
}: {
  offerId: number;
  price: number;
  max: number;
  mode: "guest" | "client" | "other";
  loginHref: string;
}) {
  const t = useTranslations("offerPage");
  const tAll = useTranslations();
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [pending, startTransition] = useTransition();

  function reserve() {
    startTransition(async () => {
      const r = await reserveAction(offerId, quantity);
      // Sėkmės atveju serverio veiksmas nukreipia į apmokėjimo langą
      if (r && !r.ok) {
        notify.error(tAll.has(r.error ?? "") ? tAll(r.error!) : tAll("errors.unexpected"));
        setQuantity(1);
        router.refresh();
      }
    });
  }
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
        <Button type="button" size="lg" disabled={pending} onClick={reserve}>
          {pending ? tAll("reservations.reserving") : t("reserve")}
        </Button>
      )}
      {mode !== "client" && (
        <p className="text-muted-foreground text-sm">{mode === "guest" ? t("loginToReserve") : t("onlyClients")}</p>
      )}
      {mode !== "other" && <p className="text-muted-foreground text-sm">{t("reserveHint")}</p>}
    </div>
  );
}
