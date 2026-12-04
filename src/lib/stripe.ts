import Stripe from "stripe";

import { getConfig } from "@/lib/config";

let client: Stripe | undefined;

/** Stripe klientas (tik kai PAYMENT_PROVIDER=stripe). */
export function getStripe(): Stripe {
  client ??= new Stripe(getConfig().STRIPE_SECRET_KEY!);
  return client;
}
