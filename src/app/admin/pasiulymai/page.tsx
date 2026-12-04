import { getTranslations } from "next-intl/server";

import { RemoveOfferButton } from "@/components/admin/admin-actions";
import { AdminSearchForm } from "@/components/admin/search-form";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatTime } from "@/lib/format";
import { listOffersForAdmin } from "@/server/offers/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** Pasiūlymų valdymas (maketas wf10, R17). */
export default async function AdminOffersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const admin = await requireUser("ADMIN");
  const query = (await searchParams).q ?? "";
  const offers = await listOffersForAdmin(admin, query);
  const t = await getTranslations("adminOffers");
  const tStatus = await getTranslations("status.offer");

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <AdminSearchForm action="/admin/pasiulymai" query={query} label={t("search")} button={t("searchButton")} />
      {offers.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[48rem] text-sm" data-testid="admin-offers">
            <thead className="bg-muted text-left">
              <tr>
                {(["offer", "restaurant", "pickup", "remaining", "status", "actions"] as const).map((c) => (
                  <th key={c} scope="col" className="px-3 py-2 font-semibold">
                    {t(`columns.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => (
                <tr key={o.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{o.title}</td>
                  <td className="px-3 py-2">{o.restaurant.name}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {formatDate(o.pickupStart)} {formatTime(o.pickupStart)}–{formatTime(o.pickupEnd)}
                  </td>
                  <td className="px-3 py-2">
                    {o.remainingQuantity} / {o.quantity}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="outline">{tStatus(o.status)}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    {o.impact ? (
                      <RemoveOfferButton
                        offerId={o.id}
                        title={o.title}
                        paid={o.impact.paid}
                        pendingPayment={o.impact.pendingPayment}
                      />
                    ) : (
                      "–"
                    )}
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
