import { getConfig } from "@/lib/config";
import { getStripe } from "@/lib/stripe";
import { parseStripeEvent } from "./stripe-events";
import type { PaymentProvider } from "./types";

const cents = (eur: number) => Math.round(eur * 100);

/**
 * Stripe realizacija: mokėjimas platformos paskyroje, vėliau išmoka Transfer
 * („separate charges and transfers“, R28). Stripe Checkout nenaudojamas (R21).
 */
export class StripePaymentProvider implements PaymentProvider {
  async createPaymentIntent(input: {
    amount: number;
    currency: string;
    reservationId: number;
    idempotencyKey: string;
  }) {
    const pi = await getStripe().paymentIntents.create(
      {
        amount: cents(input.amount),
        currency: input.currency.toLowerCase(),
        automatic_payment_methods: { enabled: true },
        metadata: { reservationId: String(input.reservationId) },
        transfer_group: `rezervacija-${input.reservationId}`,
      },
      { idempotencyKey: input.idempotencyKey },
    );
    return { id: pi.id, clientSecret: pi.client_secret! };
  }

  async clientSecret(paymentIntentId: string) {
    const pi = await getStripe().paymentIntents.retrieve(paymentIntentId);
    return pi.client_secret!;
  }

  async cancelPaymentIntent(paymentIntentId: string) {
    const stripe = getStripe();
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
    if (pi.status === "succeeded" || pi.status === "canceled") return;
    await stripe.paymentIntents.cancel(paymentIntentId);
  }

  async refund(paymentIntentId: string, idempotencyKey: string) {
    const r = await getStripe().refunds.create({ payment_intent: paymentIntentId }, { idempotencyKey });
    const status =
      r.status === "succeeded" ? "succeeded" : r.status === "failed" || r.status === "canceled" ? "failed" : "pending";
    return { id: r.id, status } as const;
  }

  async transfer(input: {
    amount: number;
    currency: string;
    destination: string;
    paymentIntentId: string;
    idempotencyKey: string;
  }) {
    const stripe = getStripe();
    const pi = await stripe.paymentIntents.retrieve(input.paymentIntentId);
    const t = await stripe.transfers.create(
      {
        amount: cents(input.amount),
        currency: input.currency.toLowerCase(),
        destination: input.destination,
        // Išmoka iš konkretaus mokėjimo lėšų (nelaukiant platformos balanso)
        ...(typeof pi.latest_charge === "string" ? { source_transaction: pi.latest_charge } : {}),
        transfer_group: pi.transfer_group ?? undefined,
      },
      { idempotencyKey: input.idempotencyKey },
    );
    return { id: t.id };
  }

  parseWebhook(payload: string, signature: string | null) {
    return parseStripeEvent(payload, signature, getConfig().STRIPE_WEBHOOK_SECRET!);
  }
}
