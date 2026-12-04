"use client";

import { useState } from "react";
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
import { Input } from "@/components/ui/input";
import { deleteAccountSchema, type DeleteAccountInput } from "@/lib/validation/users";
import { clearOfflineReservations } from "@/lib/offline-store";
import { deleteAccountAction } from "@/server/users/actions";

/** R6: kliento paskyros ištrynimas su slaptažodžiu ir patvirtinimo langu. */
export function DeleteAccount() {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const form = useForm<DeleteAccountInput>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: "" },
  });
  const { submit, pending } = useServerForm(form, (values: DeleteAccountInput) => {
    clearOfflineReservations();
    return deleteAccountAction(values);
  });
  return (
    <div className="grid gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="destructive">{t("account.delete.button")}</Button>
        </DialogTrigger>
        <DialogContent closeLabel={t("errors.close")}>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{t("account.delete.title")}</DialogTitle>
              <DialogDescription>{t("account.delete.text")}</DialogDescription>
            </DialogHeader>
            <Field
              id="deletePassword"
              label={t("account.delete.password")}
              error={form.formState.errors.password?.message}
            >
              <Input type="password" autoComplete="current-password" {...form.register("password")} />
            </Field>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {t("account.delete.cancel")}
                </Button>
              </DialogClose>
              <Button type="submit" variant="destructive" disabled={pending}>
                {t("account.delete.confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <p className="text-muted-foreground text-sm">{t("account.delete.hint")}</p>
    </div>
  );
}
