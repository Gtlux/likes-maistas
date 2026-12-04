"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { restaurantDetailsSchema, type RestaurantDetailsInput } from "@/lib/validation/restaurants";
import { updateRestaurantDetailsAction } from "@/server/restaurants/actions";

/** R12: keičiami restorano duomenys (maketas wf11). */
export function RestaurantDetailsForm({ initial, disabled }: { initial: RestaurantDetailsInput; disabled: boolean }) {
  const t = useTranslations("restaurantDetails");
  const router = useRouter();
  const form = useForm<RestaurantDetailsInput>({
    resolver: zodResolver(restaurantDetailsSchema),
    defaultValues: initial,
  });
  const { submit, pending } = useServerForm(form, updateRestaurantDetailsAction, () => router.refresh());
  const errors = form.formState.errors;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-[2fr_1fr]">
      <fieldset disabled={disabled} className="contents">
        <Field id="address" label={t("address")} error={errors.address?.message}>
          <Input autoComplete="street-address" {...form.register("address")} />
        </Field>
        <Field id="phone" label={t("phone")} error={errors.phone?.message}>
          <Input type="tel" {...form.register("phone")} />
        </Field>
        <Field id="description" label={t("description")} error={errors.description?.message} className="sm:col-span-2">
          <Textarea rows={3} {...form.register("description")} />
        </Field>
        <Field id="openingHours" label={t("openingHours")} error={errors.openingHours?.message}>
          <Input placeholder={t("openingHoursPlaceholder")} {...form.register("openingHours")} />
        </Field>
        <Field id="reminderTime" label={t("reminderTime")} error={errors.reminderTime?.message}>
          <Input type="time" {...form.register("reminderTime")} />
        </Field>
        <p className="text-muted-foreground text-sm sm:col-span-2">{t("reminderHint")}</p>
        <div className="grid gap-2 sm:col-span-2 sm:justify-items-start">
          <Button type="submit" disabled={pending}>
            {t("save")}
          </Button>
          <p className="text-muted-foreground text-sm">{t("addressHint")}</p>
        </div>
      </fieldset>
    </form>
  );
}
