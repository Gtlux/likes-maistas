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
import { clientRegistrationSchema, type ClientRegistrationInput } from "@/lib/validation/users";
import { registerClientAction } from "@/server/users/actions";

export function RegisterForm() {
  const t = useTranslations();
  const [done, setDone] = useState(false);
  const form = useForm<ClientRegistrationInput>({
    resolver: zodResolver(clientRegistrationSchema),
    defaultValues: { name: "", email: "", phone: "", password: "", passwordConfirm: "", consent: false },
  });
  const { submit, pending } = useServerForm(form, registerClientAction, () => setDone(true));
  const errors = form.formState.errors;

  if (done) {
    return (
      <div role="status" className="grid gap-2">
        <h2 className="text-lg font-semibold">{t("auth.register.doneTitle")}</h2>
        <p className="text-muted-foreground">{t("auth.register.doneText")}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field id="name" label={t("auth.register.name")} error={errors.name?.message} className="sm:col-span-2">
        <Input autoComplete="name" {...form.register("name")} />
      </Field>
      <Field id="email" label={t("auth.register.email")} error={errors.email?.message}>
        <Input type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Field id="phone" label={t("auth.register.phone")} error={errors.phone?.message}>
        <Input
          type="tel"
          autoComplete="tel"
          placeholder={t("auth.register.phonePlaceholder")}
          {...form.register("phone")}
        />
      </Field>
      <Field id="password" label={t("auth.register.password")} error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="new-password"
          placeholder={t("auth.register.passwordPlaceholder")}
          {...form.register("password")}
        />
      </Field>
      <Field id="passwordConfirm" label={t("auth.register.passwordConfirm")} error={errors.passwordConfirm?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("passwordConfirm")} />
      </Field>
      <div className="grid gap-1.5 sm:col-span-2">
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-primary mt-0.5 size-4"
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? "consent-klaida" : undefined}
            {...form.register("consent")}
          />
          <span>
            {t("auth.register.consentPrefix")}{" "}
            <Link href="/taisykles" target="_blank" className="underline">
              {t("auth.register.terms")}
            </Link>{" "}
            {t("auth.register.and")}{" "}
            <Link href="/privatumas" target="_blank" className="underline">
              {t("auth.register.privacy")}
            </Link>
          </span>
        </label>
        {errors.consent?.message && (
          <p id="consent-klaida" role="alert" className="text-destructive text-sm">
            {t(errors.consent.message)}
          </p>
        )}
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending} className="w-full">
          {t("auth.register.submit")}
        </Button>
        <p className="text-muted-foreground text-sm">{t("auth.register.hint")}</p>
      </div>
    </form>
  );
}
