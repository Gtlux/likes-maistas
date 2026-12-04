import { expect, test } from "@playwright/test";

import { createOfferScene, createUser, expectNoHorizontalScroll, login, logout, PASSWORD, prisma } from "./helpers";

async function sideMenu(page: import("@playwright/test").Page, name: string) {
  await page.getByRole("navigation", { name: "Šoninis meniu" }).getByRole("link", { name }).click();
}

test("TS27 administratorius pašalina pasiūlymą su priežastimi", async ({ page }) => {
  const { offer, staff } = await createOfferScene();
  const client = await createUser("CLIENT");
  const reservation = await prisma.reservation.create({
    data: {
      clientId: client.id,
      offerId: offer.id,
      quantity: 1,
      amount: 3.5,
      status: "PAID",
      pickupCode: "ABCDEF",
      expiresAt: new Date(),
      payment: { create: { amount: 3.5, providerOperationId: `pi_fake_e2e_${Date.now()}`, status: "SUCCEEDED" } },
    },
  });
  const admin = await createUser("ADMIN");

  await login(page, admin.email);
  await sideMenu(page, "Pasiūlymai");
  await page.getByRole("searchbox", { name: "Ieškoti pagal pavadinimą ar restoraną" }).fill(offer.title);
  await page.getByRole("button", { name: "Ieškoti" }).click();
  await expect(page).toHaveURL(/q=/);
  const row = page.getByTestId("admin-offers").getByRole("row", { name: new RegExp(offer.title) });
  await expect(row).toContainText("Aktyvus");
  await expectNoHorizontalScroll(page);

  await row.getByRole("button", { name: "Pašalinti" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: `Pašalinti pasiūlymą „${offer.title}“?` })).toBeVisible();
  await expect(dialog).toContainText("Pasiūlymas turi 1 apmokėtą rezervaciją");
  await dialog.getByRole("button", { name: "Pašalinti" }).click();
  await expect(dialog.getByText("Privalomas laukas.")).toBeVisible();
  await dialog.getByLabel("Pašalinimo priežastis *").fill("Neatitinka maisto saugos reikalavimų");
  await dialog.getByRole("button", { name: "Pašalinti" }).click();
  await expect(page.getByText("Pasiūlymas pašalintas. Klientai ir restoranas informuoti.")).toBeVisible();
  await expect(row).toContainText("Pašalintas");

  const r = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id }, include: { payment: true } });
  expect(r.status).toBe("CANCELLED");
  expect(r.payment?.status).toBe("REFUNDED");
  expect(await prisma.notification.count({ where: { recipientId: staff.id, type: "OFFER_REMOVED" } })).toBe(1);
});

test("TS38 blokavimas: negali prisijungti; atblokavus – vėl gali", async ({ page }) => {
  const client = await createUser("CLIENT", { name: `Petras ${Date.now()}` });
  const admin = await createUser("ADMIN");

  await login(page, admin.email);
  await sideMenu(page, "Vartotojai");
  await page.getByRole("link", { name: "Klientai", exact: true }).click();
  await expect(page).toHaveURL(/rodyti=klientai/);
  await page.getByRole("searchbox", { name: "Ieškoti pagal vardą ar el. paštą" }).fill(client.email);
  await page.getByRole("button", { name: "Ieškoti" }).click();
  await expect(page).toHaveURL(/rodyti=klientai/);
  const row = page.getByTestId("admin-users").getByRole("row", { name: new RegExp(client.name) });
  await expect(row).toContainText("Aktyvi");
  await expectNoHorizontalScroll(page);

  await row.getByRole("button", { name: "Užblokuoti" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("apmokėtos rezervacijos galios iki atsiėmimo laiko pabaigos");
  await dialog.getByLabel("Blokavimo priežastis *").fill("Pakartotinai pažeidžia naudojimosi taisykles");
  await dialog.getByRole("button", { name: "Užblokuoti" }).click();
  await expect(page.getByText("Paskyra užblokuota, vartotojui išsiųstas laiškas.")).toBeVisible();
  await expect(row).toContainText("Užblokuota");
  await expect
    .poll(() => prisma.testEmail.count({ where: { to: client.email, subject: "Paskyra užblokuota" } }))
    .toBe(1);

  await logout(page);
  await page.goto("/prisijungti");
  await page.getByLabel("El. paštas").fill(client.email);
  await page.getByLabel("Slaptažodis").fill(PASSWORD);
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page.getByText("Paskyra užblokuota. Susisiekite su administratoriumi.")).toBeVisible();

  await login(page, admin.email);
  await page.goto(`/admin/vartotojai?rodyti=uzblokuoti&q=${encodeURIComponent(client.email)}`);
  await row.getByRole("button", { name: "Atblokuoti" }).click();
  await dialog.getByLabel("Atblokavimo priežastis *").fill("Pažeidimas išspręstas");
  await dialog.getByRole("button", { name: "Atblokuoti" }).click();
  await expect(page.getByText("Paskyra atblokuota, vartotojui išsiųstas laiškas.")).toBeVisible();
  await expect(page.getByText("Vartotojų nerasta.")).toBeVisible(); // nebe „Užblokuoti“ filtre
  expect((await prisma.user.findUniqueOrThrow({ where: { id: client.id } })).status).toBe("ACTIVE");
});
