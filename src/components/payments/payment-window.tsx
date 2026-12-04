"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notify } from "@/lib/toast";
import { cancelPendingReservationAction, reservationStatusAction } from "@/server/reservations/actions";
import { useCountdown } from "./countdown";

type Props = {
  reservationId: number;
  offerId: number;
  amountLabel: string;
  expiresAt: string;
  serverNow: string;
  provider: "stripe" | "fake";
  clientSecret: string | null;
  publishableKey: string | null;
  returnUrl: string;
  /** Grįžus po 3D Secure – iškart laukiama webhook. */
  processing: boolean;
  summary: React.ReactNode;
};

let stripePromise: Promise<Stripe | null> | undefined;

const POLL_MS = 1500;
const POLL_LIMIT_MS = 60_000;

/** R21: apmokėjimo langas su laikmačiu, santrauka ir mokėjimo forma (maketas wfk4). */
export function PaymentWindow(props: Props) {
  const t = useTranslations("payment");
  const tAll = useTranslations();
  const router = useRouter();
  const [waiting, setWaiting] = useState(props.processing);
  const [slow, setSlow] = useState(false);
  const [cancelling, startCancel] = useTransition();
  const refresh = useCallback(() => router.refresh(), [router]);
  const time = useCountdown(props.expiresAt, props.serverNow, refresh);

  // Mokėjimo rezultatas ateina per webhook – laukiama, kol rezervacijos būsena pasikeis
  const started = useRef(0);
  useEffect(() => {
    if (!waiting) return;
    started.current = Date.now();
    const id = setInterval(async () => {
      const status = await reservationStatusAction(props.reservationId);
      if (status !== "PENDING_PAYMENT") {
        clearInterval(id);
        router.refresh();
      } else if (Date.now() - started.current > POLL_LIMIT_MS) {
        clearInterval(id);
        setSlow(true);
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [waiting, props.reservationId, router]);

  function cancel() {
    startCancel(async () => {
      const r = await cancelPendingReservationAction(props.reservationId);
      if (r.ok) {
        notify.success(tAll("reservations.paymentCancelled"));
        router.push(`/pasiulymai/${props.offerId}`);
      } else {
        notify.error(tAll.has(r.error ?? "") ? tAll(r.error!) : tAll("errors.unexpected"));
        router.refresh();
      }
    });
  }

  const form =
    props.provider === "fake" ? (
      <FakeCardForm
        reservationId={props.reservationId}
        amountLabel={props.amountLabel}
        onPaid={() => setWaiting(true)}
      />
    ) : props.clientSecret && props.publishableKey ? (
      <Elements
        stripe={(stripePromise ??= loadStripe(props.publishableKey))}
        options={{ clientSecret: props.clientSecret, locale: "lt" }}
      >
        <StripeForm amountLabel={props.amountLabel} returnUrl={props.returnUrl} onPaid={() => setWaiting(true)} />
      </Elements>
    ) : (
      <p role="alert" className="text-destructive text-sm">
        {t("formUnavailable")}
      </p>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-4">
        <div className="rounded-lg border-2 border-dashed p-4 text-center" role="timer" aria-live="off">
          <p className="text-xl font-bold">{t("validFor", { time })}</p>
          <p className="text-muted-foreground text-sm">{t("validHint")}</p>
        </div>
        {props.summary}
      </div>
      <div className="grid content-start gap-4">
        {waiting ? (
          <p role="status" className="rounded-lg border p-6 text-center">
            {slow ? t("processingSlow") : t("processing")}
          </p>
        ) : (
          form
        )}
        {!waiting && (
          <Button type="button" variant="outline" onClick={cancel} disabled={cancelling}>
            {t("cancel")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Stripe Payment Element (kortelės duomenys nepasiekia mūsų serverio). */
function StripeForm({
  amountLabel,
  returnUrl,
  onPaid,
}: {
  amountLabel: string;
  returnUrl: string;
  onPaid: () => void;
}) {
  const t = useTranslations("payment");
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError(undefined);
    const { error } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: returnUrl },
    });
    setBusy(false);
    if (!error) return onPaid();
    setError(error.message);
    // Atmetus kortelę webhook pažymės rezervaciją FAILED (R22) – laukiame būsenos
    if (error.type === "card_error") onPaid();
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-3 rounded-lg border-2 border-dashed p-4">
        <p className="text-muted-foreground text-sm">{t("secure")}</p>
        <PaymentElement />
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={!stripe || busy}>
        {t("payButton", { amount: amountLabel })}
      </Button>
    </form>
  );
}

/** Netikro teikėjo forma (PAYMENT_PROVIDER=fake): rezultatą imituoja `/api/test/mokejimai`. */
function FakeCardForm({
  reservationId,
  amountLabel,
  onPaid,
}: {
  reservationId: number;
  amountLabel: string;
  onPaid: () => void;
}) {
  const t = useTranslations("payment");
  const tAll = useTranslations();
  const [card, setCard] = useState("4242 4242 4242 4242");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/test/mokejimai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId, card }),
    });
    setBusy(false);
    if (!res.ok) return notify.error(tAll("errors.unexpected"));
    const body = (await res.json()) as { declined: boolean };
    if (body.declined) notify.error(t("declined"));
    onPaid();
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-3 rounded-lg border-2 border-dashed p-4">
        <p className="text-muted-foreground text-sm">{t("secure")}</p>
        <Field id="card" label={t("cardNumber")}>
          <Input inputMode="numeric" autoComplete="off" value={card} onChange={(e) => setCard(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="expiry" label={t("expiry")}>
            <Input placeholder="MM / YY" defaultValue="12 / 34" autoComplete="off" />
          </Field>
          <Field id="cvc" label={t("cvc")}>
            <Input placeholder="123" defaultValue="123" autoComplete="off" />
          </Field>
        </div>
        <p className="text-muted-foreground text-xs">{t("testMode")}</p>
      </div>
      <Button type="submit" size="lg" disabled={busy}>
        {t("payButton", { amount: amountLabel })}
      </Button>
    </form>
  );
}
