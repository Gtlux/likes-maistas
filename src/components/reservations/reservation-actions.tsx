"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { notify } from "@/lib/toast";
import { cancelReservationAction } from "@/server/reservations/actions";

/** „Rodyti kodą“ (wfk5, D2 4.4): kodas, patiekalas, kiekis, restorano adresas ir atsiėmimo laikas. */
export function ShowCodeButton({
  code,
  title,
  quantity,
  restaurant,
  address,
  pickup,
}: {
  code: string;
  title: string;
  quantity: number;
  restaurant: string;
  address: string;
  pickup: ReactNode;
}) {
  const t = useTranslations("reservations");
  const tAll = useTranslations();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {t("showCode")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tAll("errors.close")}>
        <DialogHeader>
          <DialogTitle>{t("codeTitle")}</DialogTitle>
          <DialogDescription>{t("codeHint")}</DialogDescription>
        </DialogHeader>
        <p
          className="rounded-xl border-4 px-4 py-5 text-center font-mono text-4xl font-bold tracking-[0.3em]"
          data-testid="pickup-code"
        >
          {code}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm" data-testid="pickup-code-details">
          <dt className="text-muted-foreground">{t("columns.offer")}</dt>
          <dd className="font-semibold">
            {title} × {quantity}
          </dd>
          <dt className="text-muted-foreground">{t("columns.restaurant")}</dt>
          <dd>
            {restaurant}, {address}
          </dd>
          <dt className="text-muted-foreground">{t("columns.pickup")}</dt>
          <dd>{pickup}</dd>
        </dl>
      </DialogContent>
    </Dialog>
  );
}

/** R24: kliento atšaukimas su patvirtinimu (PN5). */
export function CancelReservationButton({
  reservationId,
  title,
  amount,
}: {
  reservationId: number;
  title: string;
  amount: string;
}) {
  const t = useTranslations("reservations");
  const tAll = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const r = await cancelReservationAction(reservationId);
      setOpen(false);
      if (r.ok) notify.success(t("cancelled"));
      else notify.error(tAll.has(r.error ?? "") ? tAll(r.error!) : tAll("errors.unexpected"));
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {t("cancel")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tAll("errors.close")}>
        <DialogHeader>
          <DialogTitle>{t("cancelTitle", { title })}</DialogTitle>
          <DialogDescription>{t("cancelText", { amount })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t("keep")}
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" onClick={confirm} disabled={pending}>
            {t("confirmCancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
