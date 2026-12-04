import { createTranslator } from "next-intl";

import lt from "@/messages/lt.json";

/**
 * Vertėjas serverio servisams (pranešimai, el. laiškai), veikiantis ir be HTTP užklausos
 * (laiko užduotys, testai). Tekstai imami iš to paties `lt.json` (KR2).
 */
export function serverT() {
  return createTranslator({ locale: "lt", messages: lt });
}
