import { NextResponse, type NextRequest } from "next/server";

import { getConfig } from "@/lib/config";
import { completePayoutOnboarding, type OnboardingResult } from "@/server/restaurants/service";
import { auditError } from "@/server/admin/audit";
import { getCurrentUser } from "@/server/users/session";

/** R13: grįžimas iš Stripe Connect onboarding. */
// Už atvirkštinio tarpinio serverio `request.url` gali turėti vidinį adresą (pvz. 0.0.0.0), todėl naudojamas APP_URL.
const to = (path: string) => NextResponse.redirect(new URL(path, getConfig().APP_URL));

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "RESTAURANT") return to("/prisijungti");
  const accountId = request.nextUrl.searchParams.get("account") ?? "";
  let result: OnboardingResult = "invalid";
  try {
    result = await completePayoutOnboarding(user, accountId);
  } catch (e) {
    await auditError("išmokų_sąskaitos_susiejimas", e);
  }
  return to(`/restoranas/duomenys?stripe=${result}`);
}
