import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { PickupTime } from "@/components/offers/pickup-time";
import { SaveOfflineReservations } from "@/components/pwa/offline-reservations";
import { CancelReservationButton, ShowCodeButton } from "@/components/reservations/reservation-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getConfig } from "@/lib/config";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import type { OfflineReservation } from "@/lib/offline-store";
import { cn } from "@/lib/utils";
import { RESERVATION_FILTERS, type ReservationFilter } from "@/lib/validation/reservations";
import { listClientReservations } from "@/server/reservations/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

/** „Mano rezervacijos“ (maketas wfk5). */
export default async function MyReservationsPage({ searchParams }: { searchParams: Promise<{ rodyti?: string }> }) {
  const user = await requireUser("CLIENT");
  const raw = (await searchParams).rodyti;
  const filter: ReservationFilter = (RESERVATION_FILTERS as readonly string[]).includes(raw ?? "")
    ? (raw as ReservationFilter)
    : "visos";
  const now = new Date();
  const reservations = await listClientReservations(user, filter, now);
  const t = await getTranslations("reservations");
  const tStatus = await getTranslations("status.reservation");
  const currency = getConfig().APP_CURRENCY;
  const rows = reservations.map((r) => {
    const amount = formatPrice(Number(r.amount), currency);
    const refund = r.payment?.status;
    const status =
      r.status === "CANCELLED" && (refund === "REFUNDING" || refund === "REFUNDED" || refund === "REFUND_FAILED")
        ? t("statusWithRefund", { status: tStatus(r.status), refund: t(`refundStatus.${refund}`) })
        : tStatus(r.status);
    const actions =
      r.status === "PAID" ? (
        <div className="flex gap-2">
          <ShowCodeButton
            code={r.pickupCode!}
            title={r.offer.title}
            quantity={r.quantity}
            restaurant={r.offer.restaurant.name}
            address={r.offer.restaurant.address}
            pickup={<PickupTime start={r.offer.pickupStart} end={r.offer.pickupEnd} now={now} />}
          />
          {r.offer.pickupStart > now && (
            <CancelReservationButton reservationId={r.id} title={r.offer.title} amount={amount} />
          )}
        </div>
      ) : r.status === "PENDING_PAYMENT" ? (
        <Button asChild size="sm" className="justify-self-start">
          <Link href={`/rezervacijos/${r.id}/apmoketi`}>{t("pay")}</Link>
        </Button>
      ) : null;
    return {
      id: r.id,
      offerId: r.offer.id,
      title: r.offer.title,
      restaurant: r.offer.restaurant.name,
      address: r.offer.restaurant.address,
      quantity: r.quantity,
      amount,
      pickup: <PickupTime start={r.offer.pickupStart} end={r.offer.pickupEnd} now={now} />,
      status,
      actions,
    };
  });

  // 9 etapas: apmokėtų rezervacijų kodai išsaugomi naršyklėje, kad būtų matomi be interneto.
  // „Istorija“ apmokėtų nerodo, todėl tame filtre kopija neperrašoma.
  const offline: OfflineReservation[] | null =
    filter === "istorija"
      ? null
      : reservations
          .filter((r) => r.status === "PAID" && r.pickupCode)
          .map((r) => ({
            id: r.id,
            title: r.offer.title,
            restaurant: r.offer.restaurant.name,
            address: r.offer.restaurant.address,
            code: r.pickupCode!,
            pickup: `${formatDate(r.offer.pickupStart)} ${formatTime(r.offer.pickupStart)}–${formatTime(r.offer.pickupEnd)}`,
          }));

  return (
    <section className="grid gap-6">
      {offline && <SaveOfflineReservations items={offline} />}
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <nav aria-label={t("filterLabel")} className="flex flex-wrap gap-2">
        {RESERVATION_FILTERS.map((f) => (
          <Link
            key={f}
            href={f === "visos" ? "/rezervacijos" : `/rezervacijos?rodyti=${f}`}
            aria-current={filter === f ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              filter === f ? "bg-primary text-primary-foreground border-primary" : "bg-muted hover:bg-accent",
            )}
          >
            {t(`filters.${f}`)}
          </Link>
        ))}
      </nav>
      {reservations.length === 0 ? (
        <div className="grid justify-items-start gap-3">
          <p className="text-muted-foreground">{t("empty")}</p>
          <Button asChild variant="outline">
            <Link href="/">{t("browse")}</Link>
          </Button>
        </div>
      ) : (
        <>
          {/* Telefone – kortelės, nuo md – lentelė (IR3) */}
          <ul className="grid gap-3 md:hidden">
            {rows.map((r) => (
              <li key={r.id} className="grid gap-2 rounded-lg border p-4" data-testid="reservation-row">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link href={`/pasiulymai/${r.offerId}`} className="font-semibold hover:underline">
                      {r.title}
                    </Link>
                    <p className="text-muted-foreground text-sm">
                      {r.restaurant} · {r.address}
                    </p>
                  </div>
                  <Badge variant="outline">{r.status}</Badge>
                </div>
                <p className="text-sm">
                  {r.quantity} × · {r.amount} · {r.pickup}
                </p>
                {r.actions}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  {(["offer", "restaurant", "quantity", "amount", "pickup", "status", "actions"] as const).map((c) => (
                    <th key={c} scope="col" className="px-3 py-2 font-semibold">
                      {t(`columns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t align-middle" data-testid="reservation-row">
                    <td className="px-3 py-2 font-semibold">
                      <Link href={`/pasiulymai/${r.offerId}`} className="hover:underline">
                        {r.title}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      {r.restaurant}
                      <span className="text-muted-foreground block">{r.address}</span>
                    </td>
                    <td className="px-3 py-2 tabular-nums">{r.quantity}</td>
                    <td className="px-3 py-2 tabular-nums">{r.amount}</td>
                    <td className="px-3 py-2">{r.pickup}</td>
                    <td className="px-3 py-2">
                      <Badge variant="outline">{r.status}</Badge>
                    </td>
                    <td className="px-3 py-2">{r.actions ?? <span aria-hidden>–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="text-muted-foreground text-sm">{t("hint")}</p>
    </section>
  );
}
