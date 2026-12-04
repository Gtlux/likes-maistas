import { z } from "zod";

/** R33: pranešimų spindulys 1–20 km. */
export const NOTIFY_RADIUS_MIN = 1;
export const NOTIFY_RADIUS_MAX = 20;

const coordinate = (max: number) => z.number().min(-max).max(max).nullable();

/** R33: kliento pranešimų nustatymai. Vieta saugoma tik pažymėjus sutikimą. */
export const notificationSettingsSchema = z.object({
  locationConsent: z.boolean(),
  address: z.string().trim().max(200, "validation.tooLong"),
  lat: coordinate(90),
  lng: coordinate(180),
  radiusKm: z
    .number("settings.radiusRange")
    .int("settings.radiusRange")
    .min(NOTIFY_RADIUS_MIN, "settings.radiusRange")
    .max(NOTIFY_RADIUS_MAX, "settings.radiusRange"),
  emailConsent: z.boolean(),
});
export type NotificationSettingsInput = z.infer<typeof notificationSettingsSchema>;
