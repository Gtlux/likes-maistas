"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accountUpdateSchema, type AccountUpdateInput } from "@/lib/validation/users";
import { updateAccountAction } from "@/server/users/actions";

/** R5: paskyros duomenų keitimas (maketas wfk6). */
export function AccountForm({
  initial,
  nameLabel,
}: {
  initial: { name: string; email: string; phone: string };
  nameLabel?: string;
}) {
  const t = useTranslations("account");
  const router = useRouter();
  const form = useForm<AccountUpdateInput>({
    resolver: zodResolver(accountUpdateSchema),
    defaultValues: { ...initial, currentPassword: "", newPassword: "" },
  });
  const { submit, pending } = useServerForm(form, updateAccountAction, () => {
    form.resetField("currentPassword", { defaultValue: "" });
    form.resetField("newPassword", { defaultValue: "" });
    router.refresh();
  });
  const errors = form.formState.errors;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field id="name" label={nameLabel ?? t("name")} error={errors.name?.message} className="sm:col-span-2">
        <Input autoComplete="name" {...form.register("name")} />
      </Field>
      <Field id="email" label={t("email")} error={errors.email?.message} className="sm:col-span-2">
        <Input type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Field id="phone" label={t("phone")} error={errors.phone?.message} className="sm:col-span-2">
        <Input type="tel" autoComplete="tel" {...form.register("phone")} />
      </Field>
      <Field id="currentPassword" label={t("currentPassword")} error={errors.currentPassword?.message}>
        <Input type="password" autoComplete="current-password" {...form.register("currentPassword")} />
      </Field>
      <Field id="newPassword" label={t("newPassword")} error={errors.newPassword?.message}>
        <Input
          type="password"
          autoComplete="new-password"
          placeholder={t("newPasswordPlaceholder")}
          {...form.register("newPassword")}
        />
      </Field>
      <Button type="submit" variant="outline" disabled={pending} className="sm:col-span-2">
        {t("save")}
      </Button>
    </form>
  );
}
