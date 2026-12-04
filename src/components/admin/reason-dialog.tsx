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
import { Input } from "@/components/ui/input";
import { blockReasonSchema } from "@/lib/validation/users";
import type { ActionResult } from "@/server/errors";

type Texts = {
  trigger: string;
  title: string;
  description: string;
  reason: string;
  placeholder: string;
  confirm: string;
  keep: string;
};

/**
 * Administratoriaus veiksmas su privaloma priežastimi ir pasekmių patvirtinimu (PN5, maketai wf10, wf12).
 * Negrįžtamas veiksmas – raudonas mygtukas (IR4).
 */
export function ReasonDialog({
  id,
  texts,
  destructive,
  action,
}: {
  id: string;
  texts: Texts;
  destructive?: boolean;
  action: (values: { reason: string }) => Promise<ActionResult>;
}) {
  const tAll = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<{ reason: string }>({ resolver: zodResolver(blockReasonSchema), defaultValues: { reason: "" } });
  const { submit, pending } = useServerForm(form, action, () => {
    setOpen(false);
    router.refresh();
  });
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
          {texts.trigger}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tAll("errors.close")}>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{texts.title}</DialogTitle>
            <DialogDescription>{texts.description}</DialogDescription>
          </DialogHeader>
          <Field id={`priezastis-${id}`} label={`${texts.reason} *`} error={form.formState.errors.reason?.message}>
            <Input placeholder={texts.placeholder} {...form.register("reason")} />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {texts.keep}
              </Button>
            </DialogClose>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
              {texts.confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
