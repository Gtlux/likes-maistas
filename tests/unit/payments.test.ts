import { describe, expect, it } from "vitest";

import { toPaymentEvent } from "@/server/payments/provider/stripe-events";
import { normalizePickupCode } from "@/lib/validation/reservations";
import { generatePickupCode, PICKUP_CODE_ALPHABET } from "@/server/reservations/pickup-code";

describe("R23 atsiėmimo kodas", () => {
  it("6 simboliai be 0/O ir 1/I", () => {
    expect(PICKUP_CODE_ALPHABET).toHaveLength(32);
    expect(PICKUP_CODE_ALPHABET).not.toMatch(/[01OI]/);
    const codes = new Set(Array.from({ length: 500 }, generatePickupCode));
    for (const c of codes) expect(c).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(codes.size).toBeGreaterThan(495);
    expect(normalizePickupCode(" k7p 2qx ")).toBe("K7P2QX");
  });
});

describe("Stripe įvykių atvaizdavimas", () => {
  const ev = (type: string, object: object) => toPaymentEvent({ id: "evt_1", type, data: { object } } as never);
  it("mokėjimai ir grąžinimai", () => {
    expect(ev("payment_intent.succeeded", { id: "pi_1" })).toEqual({
      id: "evt_1",
      type: "payment_succeeded",
      paymentIntentId: "pi_1",
    });
    expect(
      ev("payment_intent.payment_failed", { id: "pi_1", last_payment_error: { message: "Atmesta" } }),
    ).toMatchObject({
      type: "payment_failed",
      reason: "Atmesta",
    });
    expect(ev("refund.updated", { id: "re_1", status: "succeeded", payment_intent: "pi_1" })).toMatchObject({
      type: "refund_succeeded",
      refundId: "re_1",
      paymentIntentId: "pi_1",
    });
    expect(ev("refund.updated", { id: "re_1", status: "failed", payment_intent: "pi_1" })).toMatchObject({
      type: "refund_failed",
    });
    expect(ev("refund.updated", { id: "re_1", status: "pending", payment_intent: "pi_1" }).type).toBe("ignored");
    expect(ev("account.updated", {}).type).toBe("ignored");
  });
});
