import Link from "next/link";
import type { RestaurantStatus } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import { RestaurantDecision } from "@/components/admin/restaurant-decision";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { countPendingRegistrations, getRegistration, listRegistrations } from "@/server/restaurants/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

const FILTERS: { param: string; status: RestaurantStatus }[] = [
  { param: "laukia", status: "PENDING" },
  { param: "patvirtinti", status: "APPROVED" },
  { param: "atmesti", status: "REJECTED" },
  { param: "neaktyvus", status: "INACTIVE" },
];

type Search = { busena?: string; id?: string };

function href(search: Search) {
  const p = new URLSearchParams(Object.entries(search).filter(([, v]) => v) as [string, string][]);
  return `/admin/restoranai${p.size ? `?${p}` : ""}`;
}

/** R11: restoranų registracijos (maketas wf9). */
export default async function AdminRestaurantsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireUser("ADMIN");
  const search = await searchParams;
  const t = await getTranslations();
  const filter = FILTERS.find((f) => f.param === search.busena) ?? FILTERS[0];
  const [rows, pendingCount] = await Promise.all([listRegistrations(filter.status), countPendingRegistrations()]);
  const selectedId = Number(search.id);
  const selected = Number.isInteger(selectedId) && selectedId > 0 ? await getRegistration(selectedId) : null;

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("adminRestaurants.title")}</h1>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="grid content-start gap-4">
          <nav className="flex flex-wrap gap-2" aria-label={t("adminRestaurants.title")}>
            {FILTERS.map((f) => (
              <Link
                key={f.param}
                href={href({ busena: f.param })}
                aria-current={f === filter ? "page" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  f === filter ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                )}
              >
                {t(`adminRestaurants.filters.${f.status}`)}
                {f.status === "PENDING" && ` (${pendingCount})`}
              </Link>
            ))}
          </nav>
          {rows.length === 0 ? (
            <p className="text-muted-foreground">{t("adminRestaurants.empty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="p-2">{t("adminRestaurants.colName")}</th>
                    <th className="p-2">{t("adminRestaurants.colType")}</th>
                    <th className="p-2">{t("adminRestaurants.colSubmitted")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className={cn("border-t", r.id === selected?.id && "bg-accent font-semibold")}>
                      <td className="p-2">
                        <Link
                          href={href({ busena: filter.param, id: String(r.id) })}
                          className="underline-offset-2 hover:underline"
                        >
                          {r.name}
                        </Link>
                      </td>
                      <td className="p-2">{t(`restaurantType.${r.type}`)}</td>
                      <td className="p-2 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-dashed p-4">
          {selected ? (
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{selected.name}</h2>
                <Badge variant="outline">{t(`status.restaurant.${selected.status}`)}</Badge>
              </div>
              <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] rounded-md border text-sm [&>*]:border-b [&>*]:p-2 [&>dd]:break-words">
                <dt>{t("adminRestaurants.companyCode")}</dt>
                <dd>{selected.companyCode}</dd>
                <dt>{t("adminRestaurants.type")}</dt>
                <dd>{t(`restaurantType.${selected.type}`)}</dd>
                <dt>{t("adminRestaurants.address")}</dt>
                <dd>{selected.address}</dd>
                <dt>{t("adminRestaurants.phone")}</dt>
                <dd>{selected.phone}</dd>
                <dt>{t("adminRestaurants.vmvtNumber")}</dt>
                <dd>{selected.vmvtNumber}</dd>
                <dt>{t("adminRestaurants.accountEmail")}</dt>
                <dd>{selected.account?.email}</dd>
                {selected.rejectionReason && (
                  <>
                    <dt>{t("adminRestaurants.rejectionReason")}</dt>
                    <dd>{selected.rejectionReason}</dd>
                  </>
                )}
              </dl>
              {selected.status === "PENDING" && <RestaurantDecision restaurantId={selected.id} />}
            </div>
          ) : (
            <p className="text-muted-foreground">{t("adminRestaurants.select")}</p>
          )}
        </div>
      </div>
    </section>
  );
}
