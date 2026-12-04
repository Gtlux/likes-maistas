import { expect, test } from "@playwright/test";

import { createRestaurantUser, createUser, expectNoHorizontalScroll, login } from "./helpers";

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
