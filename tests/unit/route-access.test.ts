import { describe, expect, it } from "vitest";

import { ADMIN_SESSION_MS, isSessionExpired } from "@/auth.config";
import { roleHome, routeRedirect, safeNext } from "@/lib/route-access";

describe("TS39 maršrutų apsauga pagal rolę", () => {
  it("svečias nukreipiamas prisijungti su grįžimo adresu", () => {
    expect(routeRedirect("/rezervacijos", null)).toBe("/prisijungti?next=%2Frezervacijos");
    expect(routeRedirect("/admin/vartotojai", null)).toBe("/prisijungti?next=%2Fadmin%2Fvartotojai");
    expect(routeRedirect("/", null)).toBeNull();
    expect(routeRedirect("/pasiulymai/5", null)).toBeNull();
  });

  it("klientas negali atidaryti /restoranas/* ir /admin/*", () => {
    expect(routeRedirect("/restoranas/pasiulymai", "CLIENT")).toBe("/");
    expect(routeRedirect("/admin", "CLIENT")).toBe("/");
    expect(routeRedirect("/paskyra", "CLIENT")).toBeNull();
  });

  it("darbuotojas ir administratorius – tik savo zonose", () => {
    expect(routeRedirect("/admin/restoranai", "RESTAURANT")).toBe("/restoranas/pasiulymai");
    expect(routeRedirect("/rezervacijos", "RESTAURANT")).toBe("/restoranas/pasiulymai");
    expect(routeRedirect("/restoranas", "ADMIN")).toBe("/admin/restoranai");
    expect(routeRedirect("/restoranas/duomenys", "RESTAURANT")).toBeNull();
  });

  it("prisijungęs vartotojas prisijungimo puslapio nemato", () => {
    expect(routeRedirect("/prisijungti", "ADMIN")).toBe("/admin/restoranai");
    expect(routeRedirect("/registracija/restoranas", "CLIENT")).toBe("/");
  });

  it("panašus prefiksas nelaikomas apsaugotu maršrutu", () => {
    expect(routeRedirect("/administravimas", null)).toBeNull();
  });

  it("rolių pradžios puslapiai", () => {
    expect([roleHome("CLIENT"), roleHome("RESTAURANT"), roleHome("ADMIN")]).toEqual([
      "/",
      "/restoranas/pasiulymai",
      "/admin/restoranai",
    ]);
  });

  it("next leidžia tik vidinius kelius", () => {
    expect(safeNext("/rezervacijos")).toBe("/rezervacijos");
    expect(safeNext("//blogas.lt")).toBeNull();
    expect(safeNext("https://blogas.lt")).toBeNull();
    expect(safeNext(undefined)).toBeNull();
  });
});

describe("R3 sesijos trukmė", () => {
  it("administratoriaus sesija baigiasi po 8 val., kitų – ne", () => {
    const loginAt = Date.now();
    expect(isSessionExpired({ role: "ADMIN", loginAt }, loginAt + ADMIN_SESSION_MS - 1)).toBe(false);
    expect(isSessionExpired({ role: "ADMIN", loginAt }, loginAt + ADMIN_SESSION_MS + 1)).toBe(true);
    expect(isSessionExpired({ role: "CLIENT", loginAt }, loginAt + 10 * ADMIN_SESSION_MS)).toBe(false);
  });
});
