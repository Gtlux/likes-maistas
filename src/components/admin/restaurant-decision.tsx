"use client";

import { useState, useTransition } from "react";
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
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { notify } from "@/lib/toast";
import { rejectSchema, type RejectInput } from "@/lib/validation/restaurants";
import { approveRestaurantAction, rejectRestaurantAction } from "@/server/restaurants/actions";

/** R11: patvirtinti arba atmesti su privaloma priežastimi (maketas wf9). */
export function RestaurantDecision({ restaurantId }: { restaurantId: number }) {
  const t = useTranslations();
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approving, startApprove] = useTransition();
  const form = useForm<RejectInput>({ resolver: zodResolver(rejectSchema), defaultValues: { reason: "" } });
  const { submit, pending } = useServerForm(
    form,
    (values) => rejectRestaurantAction(restaurantId, values),
    () => {
      setConfirmOpen(false);
      router.refresh();
    },
  );

  function approve() {
    startApprove(async () => {
      const r = await approveRestaurantAction(restaurantId);
      if (r.ok) {
        notify.success(t("adminRestaurants.approved"));
        router.refresh();
      } else notify.error(t(r.error ?? "errors.unexpected"));
    });
  }

  // Pirma patikrinama priežastis, tik tada atidaromas patvirtinimo langas.
  const openConfirm = form.handleSubmit(() => setConfirmOpen(true));

  return (
    <div className="grid gap-4">
      <Field id="reason" label={t("adminRestaurants.reasonLabel")} error={form.formState.errors.reason?.message}>
        <Textarea rows={3} {...form.register("reason")} />
      </Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" onClick={approve} disabled={approving || pending}>
          {t("adminRestaurants.approve")}
        </Button>
        <Button type="button" variant="destructive" onClick={openConfirm} disabled={approving || pending}>
          {t("adminRestaurants.reject")}
        </Button>
      </div>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent closeLabel={t("errors.close")}>
          <DialogHeader>
            <DialogTitle>{t("adminRestaurants.confirmRejectTitle")}</DialogTitle>
            <DialogDescription>{t("adminRestaurants.confirmRejectText")}</DialogDescription>
          </DialogHeader>
          <p className="bg-muted rounded-md p-3 text-sm">{form.getValues("reason")}</p>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("adminRestaurants.cancel")}
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" onClick={submit} disabled={pending}>
              {t("adminRestaurants.reject")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
