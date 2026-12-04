import type { MetadataRoute } from "next";
import { getTranslations } from "next-intl/server";

/** PWA manifestas (9 etapas): įdiegiama į telefoną ar kompiuterį kaip programėlė. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getTranslations("app");
  return {
    name: t("name"),
    short_name: t("shortName"),
    description: t("description"),
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "lt",
    dir: "ltr",
    background_color: "#ffffff",
    theme_color: "#2f8a4c",
    categories: ["food", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
