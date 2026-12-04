"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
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
import { Textarea } from "@/components/ui/textarea";
import { offerReasonSchema } from "@/lib/validation/offers";
import { cancelOfferAction } from "@/server/offers/actions";

/** R17: atšaukimas su priežastimi ir pasekmių patvirtinimu (PN5). */
export function CancelOfferButton({
  offerId,
  title,
  paid,
  pendingPayment,
}: {
  offerId: number;
  title: string;
  paid: number;
  pendingPayment: number;
}) {
  const t = useTranslations("offers");
  const tAll = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<{ reason: string }>({ resolver: zodResolver(offerReasonSchema), defaultValues: { reason: "" } });
  const { submit, pending } = useServerForm(
    form,
    (values) => cancelOfferAction(offerId, values),
    () => {
      setOpen(false);
      router.refresh();
    },
  );
  const fieldId = `reason-${offerId}`;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) form.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {t("cancelOffer")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tAll("errors.close")}>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("cancelTitle", { title })}</DialogTitle>
            <DialogDescription>
              {paid + pendingPayment > 0 ? t("cancelImpact", { paid, pending: pendingPayment }) : t("cancelNoImpact")}{" "}
              {t("cancelFinal")}
            </DialogDescription>
          </DialogHeader>
          <Field id={fieldId} label={`${t("reason")} *`} error={form.formState.errors.reason?.message}>
            <Textarea rows={3} placeholder={t("reasonPlaceholder")} {...form.register("reason")} />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("keep")}
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={pending}>
              {t("confirmCancel")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
