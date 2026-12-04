"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notify } from "@/lib/toast";
import { loginSchema, type LoginInput } from "@/lib/validation/users";
import { loginAction, resendVerificationAction } from "@/server/users/actions";

export function LoginForm({ next }: { next?: string }) {
  const t = useTranslations();
  const [unverified, setUnverified] = useState(false);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { submit, pending } = useServerForm(form, async (values) => {
    const result = await loginAction(values, next);
    setUnverified(!result?.ok && result?.error === "auth.errors.unverified");
    return result;
  });
  const errors = form.formState.errors;

  async function resend() {
    const result = await resendVerificationAction({ email: form.getValues("email") });
    if (result.ok) notify.success(t("auth.verificationResent"));
    else notify.error(t(result.error ?? "errors.unexpected"));
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field id="email" label={t("auth.login.email")} error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          placeholder={t("auth.login.emailPlaceholder")}
          {...form.register("email")}
        />
      </Field>
      <Field id="password" label={t("auth.login.password")} error={errors.password?.message}>
        <Input type="password" autoComplete="current-password" {...form.register("password")} />
      </Field>
      <Button type="submit" disabled={pending} className="w-full">
        {t("auth.login.submit")}
      </Button>
      {unverified && (
        <Button type="button" variant="outline" onClick={resend}>
          {t("auth.resendVerification")}
        </Button>
      )}
      <Link href="/atkurti" className="text-muted-foreground text-center text-sm hover:underline">
        {t("auth.login.forgot")}
      </Link>
    </form>
  );
}
