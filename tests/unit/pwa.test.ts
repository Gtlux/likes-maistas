import { describe, expect, it } from "vitest";

import { isPublicPage } from "@/lib/pwa";

describe("isPublicPage (service worker talpykla)", () => {
  it("vieši puslapiai kešuojami", () => {
    for (const p of ["/", "/taisykles", "/privatumas", "/pasiulymai/12"]) expect(isPublicPage(p)).toBe(true);
  });

  it("asmeniniai puslapiai ir skydeliai – ne", () => {
    for (const p of [
      "/rezervacijos",
      "/rezervacijos/5/apmoketi",
      "/paskyra",
      "/pranesimai",
      "/prisijungti",
      "/restoranas/atsiemimas",
      "/admin/vartotojai",
      "/pasiulymai/12/rezervuoti",
      "/api/health",
    ])
      expect(isPublicPage(p)).toBe(false);
  });
});
