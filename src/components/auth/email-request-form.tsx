"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { emailOnlySchema, type EmailOnlyInput } from "@/lib/validation/users";
import { requestPasswordResetAction, resendVerificationAction } from "@/server/users/actions";

/** El. pašto forma: slaptažodžio atkūrimo arba pakartotinio patvirtinimo nuorodai. */
export function EmailRequestForm({ kind, submitLabel }: { kind: "reset" | "verify"; submitLabel: string }) {
  const t = useTranslations();
  const form = useForm<EmailOnlyInput>({ resolver: zodResolver(emailOnlySchema), defaultValues: { email: "" } });
  const { submit, pending } = useServerForm(
    form,
    kind === "reset" ? requestPasswordResetAction : resendVerificationAction,
    () => form.reset(),
  );
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field id="email" label={t("auth.login.email")} error={form.formState.errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          placeholder={t("auth.login.emailPlaceholder")}
          {...form.register("email")}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
