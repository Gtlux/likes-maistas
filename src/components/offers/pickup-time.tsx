import { useTranslations } from "next-intl";

import { formatDate, formatTime, relativeDay } from "@/lib/format";

/** Atsiėmimo laikas: „šiandien 18:00–20:00“, „rytoj 09:00–10:00“ arba „2026-11-25 18:00–20:00“. */
export function PickupTime({ start, end, now }: { start: Date; end: Date; now?: Date }) {
  const t = useTranslations("pickup");
  const sameDay = formatDate(start) === formatDate(end);
  const range = sameDay
    ? `${formatTime(start)}–${formatTime(end)}`
    : `${formatTime(start)} – ${formatDate(end)} ${formatTime(end)}`;
  const day = relativeDay(start, now);
  return <>{day ? t(day, { range }) : t("date", { date: formatDate(start), range })}</>;
}
