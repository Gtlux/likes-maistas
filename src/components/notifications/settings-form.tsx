"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { LocateFixed } from "lucide-react";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NOTIFY_RADIUS_MAX,
  NOTIFY_RADIUS_MIN,
  notificationSettingsSchema,
  type NotificationSettingsInput,
} from "@/lib/validation/notifications";
import { updateNotificationSettingsAction } from "@/server/notifications/actions";
import type { NotificationSettingsView } from "@/server/notifications/settings";

const RadiusMap = dynamic(() => import("./radius-map"), { ssr: false });

/** R33: kliento pranešimų nustatymai (wfk6): vieta, spindulys, el. laiškai. */
export function NotificationSettingsForm({ initial }: { initial: NotificationSettingsView }) {
  const t = useTranslations("settings");
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [locating, setLocating] = useState(false);
  const form = useForm<NotificationSettingsInput>({
    resolver: zodResolver(notificationSettingsSchema),
    defaultValues: {
      locationConsent: initial.lat !== null,
      address: "",
      lat: null,
      lng: null,
      radiusKm: initial.radiusKm,
      emailConsent: initial.emailConsent,
    },
  });
  const { submit, pending } = useServerForm(form, updateNotificationSettingsAction, (result) => {
    if (result.data) {
      setSaved(result.data);
      form.reset({ ...form.getValues(), address: "", lat: null, lng: null });
    }
    router.refresh();
  });
  const errors = form.formState.errors;
  const [consent, radiusKm, lat, lng] = form.watch(["locationConsent", "radiusKm", "lat", "lng"]);
  const center =
    lat !== null && lng !== null
      ? { lat, lng }
      : saved.lat !== null && saved.lng !== null
        ? { lat: saved.lat, lng: saved.lng }
        : null;

  function locate() {
    form.clearErrors("address");
    if (!navigator.geolocation) return form.setError("address", { message: "settings.locationError" });
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        form.setValue("address", "");
        form.setValue("lat", pos.coords.latitude);
        form.setValue("lng", pos.coords.longitude);
        form.setValue("locationConsent", true);
      },
      () => {
        setLocating(false);
        form.setError("address", { message: "settings.locationError" });
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form onSubmit={submit} noValidate className="grid content-start gap-4">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4" {...form.register("locationConsent")} />
          <span>{t("locationConsent")}</span>
        </label>
        <Field id="settings-address" label={t("location")} error={errors.address?.message}>
          <Input
            autoComplete="street-address"
            disabled={!consent}
            placeholder={
              lat !== null ? t("usingMyLocation") : saved.lat !== null ? t("savedLocation") : t("addressPlaceholder")
            }
            {...form.register("address", {
              onChange: () => {
                form.setValue("lat", null);
                form.setValue("lng", null);
              },
            })}
          />
        </Field>
        <Button type="button" variant="outline" onClick={locate} disabled={!consent || locating}>
          <LocateFixed className="size-4" aria-hidden />
          {locating ? t("locating") : t("useMyLocation")}
        </Button>
        <div className="grid gap-1.5">
          <label htmlFor="settings-radius" className="text-sm font-medium">
            {t("radius")}: <strong>{t("km", { km: radiusKm })}</strong>
          </label>
          <input
            id="settings-radius"
            type="range"
            min={NOTIFY_RADIUS_MIN}
            max={NOTIFY_RADIUS_MAX}
            step={1}
            className="accent-primary w-full"
            {...form.register("radiusKm", { valueAsNumber: true })}
          />
          {errors.radiusKm?.message && (
            <p className="text-destructive text-sm" role="alert">
              {t("radiusRange")}
            </p>
          )}
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4" {...form.register("emailConsent")} />
          <span>{t("emailConsent")}</span>
        </label>
        {!consent && <p className="text-muted-foreground text-sm">{t("noLocationHint")}</p>}
        <Button type="submit" disabled={pending}>
          {t("save")}
        </Button>
      </form>
      <div className="bg-muted min-h-56 rounded-lg" data-testid="radius-map">
        {consent && center ? (
          <RadiusMap lat={center.lat} lng={center.lng} radiusKm={radiusKm || saved.radiusKm} />
        ) : (
          <p className="text-muted-foreground flex h-full min-h-56 items-center justify-center p-4 text-center text-sm">
            {t("mapPlaceholder")}
          </p>
        )}
      </div>
    </div>
  );
}
