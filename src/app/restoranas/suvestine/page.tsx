import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getConfig } from "@/lib/config";
import { formatDate, formatPrice } from "@/lib/format";
import { dailySummary } from "@/server/reservations/restaurant";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** Dienos suvestinė (maketas wf8, R38). Data – `?data=2026-11-21`, numatyta šiandien. */
export default async function DailySummaryPage({ searchParams }: { searchParams: Promise<{ data?: string }> }) {
  const user = await requireUser("RESTAURANT");
  const date = (await searchParams).data || formatDate(new Date());
  const summary = await dailySummary(user, date);
  if (!summary) notFound();
  const t = await getTranslations("dailySummary");
  const tStatus = await getTranslations("status.reservation");
  const money = (v: number) => formatPrice(v, getConfig().APP_CURRENCY);
  const tiles = [
    { key: "sold", value: String(summary.totals.sold) },
    { key: "pickedUp", value: String(summary.totals.pickedUp) },
    { key: "noShow", value: String(summary.totals.noShow) },
    { key: "cancelled", value: String(summary.totals.cancelled) },
    { key: "revenue", value: money(summary.totals.revenue) },
  ] as const;

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <form className="flex items-end gap-2" action="/restoranas/suvestine">
          <div className="grid gap-1.5">
            <Label htmlFor="suvestines-data">{t("date")}</Label>
            <Input id="suvestines-data" name="data" type="date" defaultValue={date} required className="w-44" />
          </div>
          <Button type="submit" variant="outline">
            {t("show")}
          </Button>
        </form>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((tile) => (
          <div key={tile.key} className="rounded-xl border p-4 text-center" data-testid={`summary-${tile.key}`}>
            <dt className="text-muted-foreground text-sm">{t(`totals.${tile.key}`)}</dt>
            <dd className="mt-1 text-2xl font-bold">{tile.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="suvestine-pasiulymai" className="grid gap-3">
        <h2 id="suvestine-pasiulymai" className="text-lg font-semibold">
          {t("offers")}
        </h2>
        {summary.offers.length === 0 ? (
          <p className="text-muted-foreground">{t("noOffers")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  {(["offer", "quantity", "sold", "pickedUp", "noShow", "revenue"] as const).map((c) => (
                    <th key={c} scope="col" className="px-3 py-2 font-semibold">
                      {t(`offerColumns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.offers.map((o) => (
                  <tr key={o.id} className="border-t">
                    <td className="px-3 py-2">{o.title}</td>
                    <td className="px-3 py-2">{o.quantity}</td>
                    <td className="px-3 py-2">{o.sold}</td>
                    <td className="px-3 py-2">{o.pickedUp}</td>
                    <td className="px-3 py-2">{o.noShow}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{money(o.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="suvestine-rezervacijos" className="grid gap-3">
        <h2 id="suvestine-rezervacijos" className="text-lg font-semibold">
          {t("reservations")}
        </h2>
        {summary.reservations.length === 0 ? (
          <p className="text-muted-foreground">{t("noReservations")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[32rem] text-sm" data-testid="summary-reservations">
              <thead className="bg-muted text-left">
                <tr>
                  {(["code", "offer", "quantity", "amount", "status"] as const).map((c) => (
                    <th key={c} scope="col" className="px-3 py-2 font-semibold">
                      {t(`reservationColumns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.reservations.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="px-3 py-2 font-mono">{r.code}</td>
                    <td className="px-3 py-2">{r.offerTitle}</td>
                    <td className="px-3 py-2">{r.quantity}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{money(r.amount)}</td>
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
    </section>
  );
}
