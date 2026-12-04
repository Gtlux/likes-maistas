import { expect, test } from "@playwright/test";

import { createRestaurantUser, createUser, expectNoHorizontalScroll, login, logout, prisma } from "./helpers";

test.beforeEach(async ({ page }) => {
  // Žemėlapio plytelės testuose nereikalingos
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
});

test("TS35 ženklelis, atidarius – perskaitytas, „Pažymėti visus“", async ({ page }) => {
  const client = await createUser("CLIENT");
  const mk = (text: string, link?: string) =>
    prisma.notification.create({ data: { recipientId: client.id, type: "REFUND_DONE", text, link } });
  await mk("Senas pranešimas");
  await mk("Grąžinta 3,50 € už „Pyragas“.", "/rezervacijos");
  await mk("Naujausias pranešimas");

  await login(page, client.email);
  const nav = page.getByRole("navigation", { name: "Pagrindinis meniu" });
  await expect(nav.getByTestId("count-badge")).toHaveText("3");
  await nav.getByRole("link", { name: /Pranešimai/ }).click();
  await expect(page.getByRole("heading", { name: "Pranešimai" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  const items = page.getByTestId("notification");
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText("Naujausias pranešimas");

  // Atidarius pranešimas pažymimas perskaitytu ir atidaroma jo nuoroda
  await items.filter({ hasText: "Grąžinta 3,50 €" }).click();
  await expect(page).toHaveURL(/\/rezervacijos$/);
  await expect(nav.getByTestId("count-badge")).toHaveText("2");

  await nav.getByRole("link", { name: /Pranešimai/ }).click();
  await page.getByRole("button", { name: "Pažymėti visus kaip perskaitytus" }).click();
  await expect(page.getByText("Visi pranešimai pažymėti kaip perskaityti.")).toBeVisible();
  await expect(nav.getByTestId("count-badge")).toHaveCount(0);
  await expect(page.locator('[data-testid="notification"][data-read="false"]')).toHaveCount(0);
});

test("TS36 pranešimų nustatymus mato ir keičia tik klientas", async ({ page }) => {
  const client = await createUser("CLIENT");
  await login(page, client.email);
  await page.getByRole("navigation", { name: "Pagrindinis meniu" }).getByRole("link", { name: "Paskyra" }).click();
  await expect(page.getByRole("heading", { name: "Pranešimų nustatymai" })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Be sutikimo vietos įvesti negalima
  await expect(page.getByLabel("Vieta", { exact: true })).toBeDisabled();
  await page.getByLabel(/Sutinku, kad mano vieta būtų išsaugota/).check();
  await page.getByLabel("Vieta", { exact: true }).fill("nerastas adresas");
  await page.getByRole("button", { name: "Išsaugoti nustatymus" }).click();
  await expect(page.getByText("Adresas nerastas. Patikslinkite jį.")).toBeVisible();

  await page.getByLabel("Vieta", { exact: true }).fill("Gedimino pr. 9, Vilnius");
  const radius = page.getByLabel(/Spindulys/);
  await radius.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Spindulys: 7 km")).toBeVisible();
  await page.getByLabel("Gauti el. laiškus apie naujus pasiūlymus").check();
  await page.getByRole("button", { name: "Išsaugoti nustatymus" }).click();
  await expect(page.getByText("Nustatymai išsaugoti.")).toBeVisible();
  await expect(page.getByTestId("radius-map").locator(".leaflet-container")).toBeVisible();
  const s = await prisma.notificationSettings.findUniqueOrThrow({ where: { userId: client.id } });
  expect(s).toMatchObject({ radiusKm: 7, emailConsent: true });
  expect(s.lat).not.toBeNull();

  // Atšaukus sutikimą vieta ištrinama
  await page.getByLabel(/Sutinku, kad mano vieta būtų išsaugota/).uncheck();
  await page.getByRole("button", { name: "Išsaugoti nustatymus" }).click();
  await expect(page.getByText("Nustatymai išsaugoti.").first()).toBeVisible();
  await expect
    .poll(async () => (await prisma.notificationSettings.findUniqueOrThrow({ where: { userId: client.id } })).lat)
    .toBeNull();

  // Restorano darbuotojas nustatymų nemato
  await logout(page);
  const staff = await createRestaurantUser();
  await login(page, staff.email);
  await page.goto("/restoranas/paskyra");
  await expect(page.getByRole("heading", { name: "Paskyra" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pranešimų nustatymai" })).toHaveCount(0);
  await page.goto("/pranesimai");
  await expect(page).toHaveURL(/\/restoranas\//);
});

test("IR1 restorano viršutinėje juostoje – „Pranešimai (n)“ (maketai wf5–wf12)", async ({ page }) => {
  const staff = await createRestaurantUser();
  await prisma.notification.create({
    data: { recipientId: staff.id, type: "POST_REMINDER", text: "Laikas paskelbti pasiūlymą" },
  });
  await login(page, staff.email);
  const top = page.getByTestId("top-notifications");
  await expect(top.getByTestId("count-badge")).toHaveText("1");
  await top.click();
  await expect(page).toHaveURL(/\/restoranas\/pranesimai$/);
  await expect(page.getByRole("heading", { name: "Pranešimai" })).toBeVisible();
});
