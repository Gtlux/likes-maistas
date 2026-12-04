import type { User } from "@prisma/client";

import { prisma } from "@/lib/db";
import { notificationSettingsSchema } from "@/lib/validation/notifications";
import { DomainError } from "@/server/errors";
import { getGeocoder } from "@/server/restaurants/geocoder";
import { parse } from "@/server/validation";

/** R33: nustatymus mato ir keičia tik klientas. */
function requireClient(user: Pick<User, "role">) {
  if (user.role !== "CLIENT") throw new DomainError("errors.forbidden");
}

export type NotificationSettingsView = {
  lat: number | null;
  lng: number | null;
  radiusKm: number;
  emailConsent: boolean;
};

export async function getNotificationSettings(user: User): Promise<NotificationSettingsView> {
  requireClient(user);
  const s = await prisma.notificationSettings.findUnique({ where: { userId: user.id } });
  return {
    lat: s?.lat != null ? Number(s.lat) : null,
    lng: s?.lng != null ? Number(s.lng) : null,
    radiusKm: s?.radiusKm ?? 3,
    emailConsent: s?.emailConsent ?? false,
  };
}

/**
 * R33: vieta (adresas → koordinatės arba naršyklės vieta), spindulys 1–20 km, sutikimas gauti laiškus.
 * Be sutikimo vieta neišsaugoma, o anksčiau išsaugota ištrinama.
 */
export async function updateNotificationSettings(user: User, input: unknown): Promise<NotificationSettingsView> {
  requireClient(user);
  const data = parse(notificationSettingsSchema, input);
  let coords: { lat: number; lng: number } | null = null;
  if (data.locationConsent) {
    if (data.address) {
      let found: { lat: number; lng: number } | null;
      try {
        found = await getGeocoder().geocode(data.address);
      } catch {
        throw DomainError.field("address", "settings.geocoderUnavailable");
      }
      if (!found) throw DomainError.field("address", "settings.addressNotFound");
      coords = found;
    } else if (data.lat !== null && data.lng !== null) {
      coords = { lat: data.lat, lng: data.lng };
    } else {
      const current = await getNotificationSettings(user);
      if (current.lat === null || current.lng === null) throw DomainError.field("address", "settings.locationRequired");
      coords = { lat: current.lat, lng: current.lng };
    }
  }
  const values = {
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
    radiusKm: data.radiusKm,
    emailConsent: data.emailConsent,
  };
  await prisma.notificationSettings.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...values },
    update: values,
  });
  return values;
}
