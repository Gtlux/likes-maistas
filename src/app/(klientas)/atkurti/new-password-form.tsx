"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validation/users";
import { resetPasswordAction } from "@/server/users/actions";

export function NewPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth.reset");
  const router = useRouter();
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: "", passwordConfirm: "" },
  });
  const { submit, pending } = useServerForm(form, resetPasswordAction, () => router.push("/prisijungti"));
  const errors = form.formState.errors;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field id="password" label={t("newPassword")} error={errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field id="passwordConfirm" label={t("confirm")} error={errors.passwordConfirm?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("passwordConfirm")} />
      </Field>
      <Button type="submit" disabled={pending}>
        {t("save")}
      </Button>
    </form>
  );
}
