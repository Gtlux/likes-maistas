import { getConfig } from "@/lib/config";
import { FakePaymentProvider } from "./fake";
import { StripePaymentProvider } from "./stripe";
import type { PaymentProvider } from "./types";

let provider: PaymentProvider | undefined;

/** Teikėjas pagal `PAYMENT_PROVIDER`. */
export function getPaymentProvider(): PaymentProvider {
  provider ??= getConfig().PAYMENT_PROVIDER === "stripe" ? new StripePaymentProvider() : new FakePaymentProvider();
  return provider;
}

/** Testams. */
export function setPaymentProvider(p: PaymentProvider | undefined) {
  provider = p;
}

export * from "./types";
