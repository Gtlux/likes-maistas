import Stripe from "stripe";

import { InvalidSignatureError, type PaymentEvent } from "./types";

// Parašo tikrinimui API rakto nereikia – naudojamas tik `webhooks` įrankis.
const verifier = new Stripe("sk_test_parašo_tikrinimas");

/** Stripe formato įvykio patikrinimas (`Stripe-Signature`) ir pavertimas mūsų tipu. */
export function parseStripeEvent(payload: string, signature: string | null, secret: string): PaymentEvent {
  let event: Stripe.Event;
  try {
    if (!signature) throw new Error("nėra parašo");
    event = verifier.webhooks.constructEvent(payload, signature, secret);
  } catch {
    throw new InvalidSignatureError();
  }
  return toPaymentEvent(event);
}

function idOf(v: string | { id: string } | null | undefined): string {
  return typeof v === "string" ? v : (v?.id ?? "");
}

export function toPaymentEvent(event: Stripe.Event): PaymentEvent {
  switch (event.type) {
    case "payment_intent.succeeded":
      return { id: event.id, type: "payment_succeeded", paymentIntentId: event.data.object.id };
    case "payment_intent.payment_failed":
      return {
        id: event.id,
        type: "payment_failed",
        paymentIntentId: event.data.object.id,
        reason: event.data.object.last_payment_error?.message ?? undefined,
      };
    case "refund.updated": {
      const refund = event.data.object;
      const paymentIntentId = idOf(refund.payment_intent);
      if (refund.status === "succeeded") {
        return { id: event.id, type: "refund_succeeded", paymentIntentId, refundId: refund.id };
      }
      if (refund.status === "failed" || refund.status === "canceled") {
        return { id: event.id, type: "refund_failed", paymentIntentId, refundId: refund.id };
      }
      return { id: event.id, type: "ignored", stripeType: event.type };
    }
    default:
      return { id: event.id, type: "ignored", stripeType: event.type };
  }
}

/** Pasirašytas Stripe formato įvykis – netikram teikėjui ir testams. */
export function signStripeEvent(event: object, secret: string): { payload: string; signature: string } {
  const payload = JSON.stringify(event);
  const signature = verifier.webhooks.generateTestHeaderString({ payload, secret });
  return { payload, signature };
}
