import { z } from "zod";

import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { FAKE_DECLINED_CARD, fakeWebhook } from "@/server/payments/provider/fake";
import { getPaymentProvider } from "@/server/payments/provider";
import { handlePaymentEvent } from "@/server/payments/service";
import { getCurrentUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ reservationId: z.number().int().positive(), card: z.string().max(30).default("") });

/**
 * Testinis maršrutas (tik `PAYMENT_PROVIDER=fake`): imituoja Stripe webhook sėkmę arba nesėkmę.
 * Kortelė 4000 0000 0000 0002 – atmetama, kitos – sėkmingos (kaip Stripe testavimo kortelės).
 * Įvykis pasirašomas ir apdorojamas tuo pačiu keliu kaip tikras webhook.
 */
export async function POST(request: Request) {
  if (getConfig().PAYMENT_PROVIDER !== "fake") return new Response(null, { status: 404 });
  const user = await getCurrentUser();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!user || !parsed.success) return new Response(null, { status: 400 });
  const payment = await prisma.payment.findFirst({
    where: { reservationId: parsed.data.reservationId, reservation: { clientId: user.id } },
  });
  if (!payment) return new Response(null, { status: 404 });
  const declined = parsed.data.card.replace(/\s/g, "") === FAKE_DECLINED_CARD;
  const { payload, signature } = declined
    ? fakeWebhook("payment_intent.payment_failed", payment.providerOperationId, "Kortelė atmesta")
    : fakeWebhook("payment_intent.succeeded", payment.providerOperationId);
  const result = await handlePaymentEvent(getPaymentProvider().parseWebhook(payload, signature));
  return Response.json({ result, declined });
}
