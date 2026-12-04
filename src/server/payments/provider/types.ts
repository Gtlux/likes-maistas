/** Mokėjimų teikėjo sąsaja (PP2): Stripe arba netikra realizacija testams ir demonstracijai. */

export type PaymentIntentResult = { id: string; clientSecret: string };

export type RefundResult = { id: string; status: "succeeded" | "pending" | "failed" };

/** Teikėjo įvykis, jau patikrintas ir paverstas mūsų tipu (R22, R27). */
export type PaymentEvent =
  | { id: string; type: "payment_succeeded"; paymentIntentId: string }
  | { id: string; type: "payment_failed"; paymentIntentId: string; reason?: string }
  | { id: string; type: "refund_succeeded"; paymentIntentId: string; refundId: string }
  | { id: string; type: "refund_failed"; paymentIntentId: string; refundId: string }
  | { id: string; type: "ignored"; stripeType: string };

export class InvalidSignatureError extends Error {
  constructor() {
    super("Neteisingas webhook parašas");
    this.name = "InvalidSignatureError";
  }
}

export interface PaymentProvider {
  /** `amount` – eurais; teikėjui perduodama centais. */
  createPaymentIntent(input: {
    amount: number;
    currency: string;
    reservationId: number;
    idempotencyKey: string;
  }): Promise<PaymentIntentResult>;
  /** Kliento slaptas raktas Payment Element formai. */
  clientSecret(paymentIntentId: string): Promise<string>;
  cancelPaymentIntent(paymentIntentId: string): Promise<void>;
  refund(paymentIntentId: string, idempotencyKey: string): Promise<RefundResult>;
  /** Išmoka restoranui (R28, 6 etapas). */
  transfer(input: {
    amount: number;
    currency: string;
    destination: string;
    paymentIntentId: string;
    idempotencyKey: string;
  }): Promise<{ id: string }>;
  /** Patikrina parašą (SR7) ir grąžina įvykį; neteisingas parašas – `InvalidSignatureError`. */
  parseWebhook(payload: string, signature: string | null): PaymentEvent;
}
