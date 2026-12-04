import { getTranslations } from "next-intl/server";

import { PickupCheck } from "@/components/pickup/pickup-check";
import { Badge } from "@/components/ui/badge";
import { listTodayReservations } from "@/server/reservations/restaurant";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** Atsiėmimo kodo patikrinimas ir šiandienos rezervacijos (maketas wf7, R25). */
export default async function PickupPage() {
  const user = await requireUser("RESTAURANT");
  const reservations = await listTodayReservations(user);
  const t = await getTranslations("pickupCheck");
  const tStatus = await getTranslations("status.reservation");

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div className="grid gap-8 lg:grid-cols-2">
        <PickupCheck />
        <section aria-labelledby="siandienos-rezervacijos" className="grid content-start gap-3">
          <h2 id="siandienos-rezervacijos" className="text-lg font-semibold">
            {t("today")}
          </h2>
          {reservations.length === 0 ? (
            <p className="text-muted-foreground">{t("todayEmpty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm" data-testid="today-reservations">
                <thead className="bg-muted text-left">
                  <tr>
                    {(["code", "offer", "quantity", "status"] as const).map((c) => (
                      <th key={c} scope="col" className="px-3 py-2 font-semibold">
                        {t(`columns.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reservations.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="px-3 py-2 font-mono">{r.pickupCode}</td>
                      <td className="px-3 py-2">{r.offer.title}</td>
                      <td className="px-3 py-2">{r.quantity}</td>
                      <td className="px-3 py-2">
                        <Badge variant="outline">{tStatus(r.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
