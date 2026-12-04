import { createHash, randomBytes } from "node:crypto";

import { getConfig } from "@/lib/config";
import { parseStripeEvent, signStripeEvent } from "./stripe-events";
import type { PaymentProvider, RefundResult } from "./types";

const rand = () => randomBytes(8).toString("hex");

/** Netikro teikėjo webhook raktas: `STRIPE_WEBHOOK_SECRET` arba išvestas iš `AUTH_SECRET` (ne viešas). */
export function fakeWebhookSecret(): string {
  const c = getConfig();
  return c.STRIPE_WEBHOOK_SECRET ?? `whsec_${createHash("sha256").update(`netikras:${c.AUTH_SECRET}`).digest("hex")}`;
}

/** Testinės kortelės kaip Stripe: ši atmetama, kitos – sėkmingos. */
export const FAKE_DECLINED_CARD = "4000000000000002";

/**
 * Netikras mokėjimų teikėjas: be tinklo, ID `pi_fake_…`. Mokėjimo rezultatą imituoja
 * testinis maršrutas `/api/test/mokejimai`, siunčiantis Stripe formato pasirašytą įvykį.
 */
export class FakePaymentProvider implements PaymentProvider {
  async createPaymentIntent() {
    const id = `pi_fake_${rand()}`;
    return { id, clientSecret: `${id}_secret_fake` };
  }

  async clientSecret(paymentIntentId: string) {
    return `${paymentIntentId}_secret_fake`;
  }

  async cancelPaymentIntent(_paymentIntentId: string) {}

  async refund(_paymentIntentId: string, _idempotencyKey: string): Promise<RefundResult> {
    return { id: `re_fake_${rand()}`, status: "succeeded" };
  }

  async transfer(_input: Parameters<PaymentProvider["transfer"]>[0]) {
    return { id: `tr_fake_${rand()}` };
  }

  parseWebhook(payload: string, signature: string | null) {
    return parseStripeEvent(payload, signature, fakeWebhookSecret());
  }
}

/** Pasirašytas netikro teikėjo įvykis (testams ir `/api/test/mokejimai`). */
export function fakeWebhook(
  type: "payment_intent.succeeded" | "payment_intent.payment_failed",
  paymentIntentId: string,
  reason?: string,
) {
  const event = {
    id: `evt_fake_${rand()}`,
    object: "event",
    type,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: paymentIntentId,
        object: "payment_intent",
        last_payment_error: reason ? { message: reason } : null,
      },
    },
  };
  return signStripeEvent(event, fakeWebhookSecret());
}
