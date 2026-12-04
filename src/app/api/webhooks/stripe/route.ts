import { auditError } from "@/server/admin/audit";
import { getPaymentProvider, InvalidSignatureError } from "@/server/payments/provider";
import { handlePaymentEvent } from "@/server/payments/service";

export const dynamic = "force-dynamic";

/**
 * R22: mokėjimų rezultatai tik iš Stripe webhook su patikrintu parašu (SR7).
 * Klaidos atveju grąžinama 500 – Stripe įvykį atsiųs dar kartą (apdorojama vieną kartą, PT4).
 */
export async function POST(request: Request) {
  const payload = await request.text();
  let event;
  try {
    event = getPaymentProvider().parseWebhook(payload, request.headers.get("stripe-signature"));
  } catch (e) {
    if (e instanceof InvalidSignatureError) return Response.json({ error: "invalid signature" }, { status: 400 });
    throw e;
  }
  try {
    const result = await handlePaymentEvent(event);
    return Response.json({ received: true, result });
  } catch (e) {
    await auditError("stripe_webhook", e);
    return Response.json({ error: "processing failed" }, { status: 500 });
  }
}
