import { expect, test } from "@playwright/test";

async function expectNoHorizontalScroll(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("pradinis puslapis su kliento viršutiniu meniu", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "lt");
  await expect(page.getByRole("heading", { name: "Pasiūlymai netoliese" })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Pagrindinis meniu" });
  for (const item of ["Pasiūlymai", "Mano rezervacijos", "Pranešimai", "Paskyra"]) {
    await expect(menu.getByRole("link", { name: item })).toBeVisible();
  }
  await expect(menu.getByRole("link", { name: "Pasiūlymai" })).toHaveAttribute("aria-current", "page");
  await expectNoHorizontalScroll(page);
});

test("restorano langai su šoniniu meniu", async ({ page }) => {
  await page.goto("/restoranas");
  await expect(page).toHaveURL(/\/restoranas\/pasiulymai$/);
  const menu = page.getByRole("navigation", { name: "Šoninis meniu" });
  await expect(menu.getByRole("link", { name: "Kodo patikrinimas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mano pasiūlymai" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("sveikatos patikra", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.ok()).toBeTruthy();
  expect(await res.json()).toEqual({ status: "ok" });
});
