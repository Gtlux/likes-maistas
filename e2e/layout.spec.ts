import { expect, test } from "@playwright/test";

import { createOfferScene, createRestaurantUser, createUser, expectNoHorizontalScroll, login } from "./helpers";

test("svečias mato tik „Pasiūlymai“ ir prisijungimo mygtukus", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "lt");
  await expect(page.getByRole("heading", { name: "Pasiūlymai netoliese" })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Pagrindinis meniu" });
  await expect(menu.getByRole("link", { name: "Pasiūlymai" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "Mano rezervacijos" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Prisijungti" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Registruotis" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("klientas mato visą viršutinį meniu", async ({ page }) => {
  const user = await createUser("CLIENT", { name: "Jonas" });
  await login(page, user.email);
  const menu = page.getByRole("navigation", { name: "Pagrindinis meniu" });
  for (const item of ["Pasiūlymai", "Mano rezervacijos", "Pranešimai", "Paskyra"]) {
    await expect(menu.getByRole("link", { name: item })).toBeVisible();
  }
  await expect(page.getByText("Jonas")).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("restorano darbuotojas – šoninis meniu", async ({ page }) => {
  const user = await createRestaurantUser();
  await login(page, user.email);
  await expect(page).toHaveURL(/\/restoranas\/pasiulymai$/);
  const menu = page.getByRole("navigation", { name: "Šoninis meniu" });
  await expect(menu.getByRole("link", { name: "Kodo patikrinimas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mano pasiūlymai" })).toBeVisible();
  await expect(page.getByText("E2E kepykla")).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("sveikatos patikra", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.ok()).toBeTruthy();
  expect(await res.json()).toEqual({ status: "ok" });
});

// TS43: pagrindiniai visų rolių langai 360 px pločio ekrane – be horizontalaus slinkimo (IR3)
test.describe("TS43 360 px ekranas", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 400, "tik mobilaus ekrano projektas");

  test.beforeEach(async ({ page }) => {
    // Žemėlapio plytelės testuose nereikalingos
    await page.route(/tile\.openstreetmap\.org/, (route) => route.abort());
  });

  async function checkPages(page: import("@playwright/test").Page, paths: string[]) {
    for (const path of paths) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("h1").first(), path).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path}: horizontalus slinkimas`).toBeLessThanOrEqual(0);
    }
  }

  test("svečio ir kliento langai", async ({ page }) => {
    const { offer } = await createOfferScene();
    await checkPages(page, [
      "/",
      `/pasiulymai/${offer.id}`,
      "/prisijungti",
      "/registracija",
      "/taisykles",
      "/privatumas",
    ]);
    const client = await createUser("CLIENT");
    await login(page, client.email);
    await checkPages(page, ["/rezervacijos", "/pranesimai", "/paskyra"]);
  });

  test("restorano darbuotojo langai", async ({ page }) => {
    const { staff, offer } = await createOfferScene();
    await login(page, staff.email);
    await checkPages(page, [
      "/restoranas/pasiulymai",
      "/restoranas/pasiulymai/naujas",
      `/restoranas/pasiulymai/${offer.id}`,
      "/restoranas/atsiemimas",
      "/restoranas/suvestine",
      "/restoranas/duomenys",
      "/restoranas/pranesimai",
      "/restoranas/paskyra",
    ]);
  });

  test("administratoriaus langai", async ({ page }) => {
    const admin = await createUser("ADMIN");
    await login(page, admin.email);
    await checkPages(page, [
      "/admin/restoranai",
      "/admin/pasiulymai",
      "/admin/vartotojai",
      "/admin/grazinimai",
      "/admin/pranesimai",
      "/admin/paskyra",
    ]);
  });
});
