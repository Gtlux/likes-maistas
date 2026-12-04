import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PickupTime } from "@/components/offers/pickup-time";
import { PaymentWindow } from "@/components/payments/payment-window";
import { Button } from "@/components/ui/button";
import { getConfig } from "@/lib/config";
import { formatPrice, formatTime } from "@/lib/format";
import { getClientReservation, paymentClientSecret } from "@/server/reservations/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** R21–R23: apmokėjimas ir rezervacijos patvirtinimas (maketas wfk4). */
export default async function PaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ redirect_status?: string }>;
}) {
  const user = await requireUser("CLIENT");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const r = await getClientReservation(user, id);
  if (!r) notFound();
  const t = await getTranslations("payment");
  const config = getConfig();
  const amount = formatPrice(Number(r.amount), config.APP_CURRENCY);
  const { offer } = r;

  const summary = (
    <div className="grid gap-1 rounded-lg border-2 p-4" data-testid="reservation-summary">
      <p className="font-semibold">
        {offer.title} × {r.quantity}
      </p>
      <p className="text-muted-foreground text-sm">
        {offer.restaurant.name} · {offer.restaurant.address}
      </p>
      <p className="text-muted-foreground text-sm">
        {r.status === "PAID" ? (
          t.rich("paidSummary", {
            pickup: () => <PickupTime start={offer.pickupStart} end={offer.pickupEnd} />,
            amount,
          })
        ) : (
          <>
            {t("summaryPickup")}
            <PickupTime start={offer.pickupStart} end={offer.pickupEnd} />
          </>
        )}
      </p>
      {r.status === "PENDING_PAYMENT" && (
        <p className="mt-2">
          {t("toPay")} <strong>{amount}</strong>
        </p>
      )}
    </div>
  );

  if (r.status === "PAID") {
    return (
      <section className="grid gap-8 py-4 md:grid-cols-2 md:items-center">
        <div className="grid justify-items-center gap-3 text-center">
          <CircleCheck className="size-20" aria-hidden strokeWidth={1.5} />
          <h1 className="text-3xl font-bold">{t("paidTitle")}</h1>
          <p className="text-muted-foreground">{t("paidHint")}</p>
          <p
            className="w-full max-w-sm rounded-xl border-4 px-6 py-5 font-mono text-5xl font-bold tracking-[0.3em]"
            data-testid="pickup-code"
            aria-label={r.pickupCode!.split("").join(" ")}
          >
            {r.pickupCode}
          </p>
        </div>
        <div className="grid gap-4">
          {summary}
          <p className="text-muted-foreground text-sm">{t("cancelUntil", { time: formatTime(offer.pickupStart) })}</p>
          <Button asChild size="lg">
            <Link href="/rezervacijos">{t("myReservations")}</Link>
          </Button>
        </div>
      </section>
    );
  }

  if (r.status !== "PENDING_PAYMENT") {
    if (r.status !== "FAILED") redirect("/rezervacijos");
    return (
      <section className="mx-auto grid max-w-lg gap-4 py-8 text-center">
        <h1 className="text-2xl font-bold">{t("failedTitle")}</h1>
        <p className="text-muted-foreground">{t("failedText")}</p>
        <Button asChild>
          <Link href={`/pasiulymai/${offer.id}`}>{t("backToOffer")}</Link>
        </Button>
      </section>
    );
  }

  const provider = config.PAYMENT_PROVIDER;
  let clientSecret: string | null = null;
  if (provider === "stripe") {
    try {
      clientSecret = await paymentClientSecret(user, r.id);
    } catch {
      clientSecret = null;
    }
  }
  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <PaymentWindow
        reservationId={r.id}
        offerId={offer.id}
        amountLabel={amount}
        expiresAt={r.expiresAt.toISOString()}
        serverNow={new Date().toISOString()}
        provider={provider}
        clientSecret={clientSecret}
        publishableKey={config.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? null}
        returnUrl={`${config.APP_URL}/rezervacijos/${r.id}/apmoketi`}
        processing={(await searchParams).redirect_status === "succeeded"}
        summary={summary}
      />
    </section>
  );
}
