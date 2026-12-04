import { getTranslations } from "next-intl/server";

import { getConfig } from "@/lib/config";
import { formatDateTime, formatPrice } from "@/lib/format";
import { listFailedRefunds } from "@/server/admin/refunds";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** Nepavykę grąžinimai (R27): administratorius juos sutvarko rankiniu būdu. */
export default async function AdminRefundsPage() {
  const admin = await requireUser("ADMIN");
  const payments = await listFailedRefunds(admin);
  const t = await getTranslations("adminRefunds");

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="text-muted-foreground max-w-3xl text-sm">{t("intro")}</p>
      {payments.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[56rem] text-sm" data-testid="failed-refunds">
            <thead className="bg-muted text-left">
              <tr>
                {(["reservation", "client", "offer", "amount", "attempts", "operation", "cancelled"] as const).map(
                  (c) => (
                    <th key={c} scope="col" className="px-3 py-2 font-semibold">
                      {t(`columns.${c}`)}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-3 py-2">#{p.reservation.id}</td>
                  <td className="px-3 py-2">
                    {p.reservation.client.name}
                    <span className="text-muted-foreground block break-all">{p.reservation.client.email}</span>
                  </td>
                  <td className="px-3 py-2">
                    {p.reservation.offer.title}
                    <span className="text-muted-foreground block">{p.reservation.offer.restaurant.name}</span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {formatPrice(Number(p.amount), getConfig().APP_CURRENCY)}
                  </td>
                  <td className="px-3 py-2">{p.refundAttempts}</td>
                  <td className="px-3 py-2 font-mono text-xs break-all">{p.providerOperationId}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {p.reservation.cancelledAt ? formatDateTime(p.reservation.cancelledAt) : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
