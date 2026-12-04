"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  RESTAURANT_TYPES,
  restaurantRegistrationSchema,
  type RestaurantRegistrationInput,
} from "@/lib/validation/restaurants";
import { registerRestaurantAction } from "@/server/restaurants/actions";

/** R9: restorano registracija (maketas wfr). */
export function RestaurantRegisterForm() {
  const t = useTranslations();
  const tr = useTranslations("restaurantRegistration");
  const [done, setDone] = useState(false);
  const form = useForm<RestaurantRegistrationInput>({
    resolver: zodResolver(restaurantRegistrationSchema),
    defaultValues: {
      name: "",
      companyCode: "",
      type: "RESTAURANT",
      phone: "",
      address: "",
      vmvtNumber: "",
      accountName: "",
      email: "",
      password: "",
      passwordConfirm: "",
      consent: false,
    },
  });
  const { submit, pending } = useServerForm(form, registerRestaurantAction, () => setDone(true));
  const errors = form.formState.errors;

  if (done) {
    return (
      <Card className="max-w-xl">
        <CardContent className="grid gap-2 pt-6" role="status">
          <h2 className="text-lg font-semibold">{tr("doneTitle")}</h2>
          <p className="text-muted-foreground">{tr("doneText")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{tr("restaurantSection")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label={tr("name")} error={errors.name?.message}>
              <Input autoComplete="organization" {...form.register("name")} />
            </Field>
            <Field id="companyCode" label={tr("companyCode")} error={errors.companyCode?.message}>
              <Input inputMode="numeric" {...form.register("companyCode")} />
            </Field>
            <Field id="type" label={tr("type")} error={errors.type?.message}>
              <NativeSelect {...form.register("type")}>
                {RESTAURANT_TYPES.map((v) => (
                  <option key={v} value={v}>
                    {t(`restaurantType.${v}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="phone" label={tr("phone")} error={errors.phone?.message}>
              <Input type="tel" autoComplete="tel" placeholder="+370" {...form.register("phone")} />
            </Field>
            <Field id="address" label={tr("address")} error={errors.address?.message} className="sm:col-span-2">
              <Input
                autoComplete="street-address"
                placeholder={tr("addressPlaceholder")}
                {...form.register("address")}
              />
            </Field>
            <Field
              id="vmvtNumber"
              label={tr("vmvtNumber")}
              error={errors.vmvtNumber?.message}
              className="sm:col-span-2"
            >
              <Input {...form.register("vmvtNumber")} />
            </Field>
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader>
            <CardTitle>
              <h2>{tr("accountSection")}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              id="accountName"
              label={tr("accountName")}
              error={errors.accountName?.message}
              className="sm:col-span-2"
            >
              <Input {...form.register("accountName")} />
            </Field>
            <Field id="email" label={tr("email")} error={errors.email?.message} className="sm:col-span-2">
              <Input type="email" autoComplete="email" {...form.register("email")} />
            </Field>
            <Field id="password" label={tr("password")} error={errors.password?.message}>
              <Input
                type="password"
                autoComplete="new-password"
                placeholder={t("auth.register.passwordPlaceholder")}
                {...form.register("password")}
              />
            </Field>
            <Field id="passwordConfirm" label={tr("passwordConfirm")} error={errors.passwordConfirm?.message}>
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
          </CardContent>
        </Card>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="submit" size="lg" disabled={pending}>
          {tr("submit")}
        </Button>
        <p className="text-muted-foreground text-sm">{tr("hint")}</p>
      </div>
    </form>
  );
}
