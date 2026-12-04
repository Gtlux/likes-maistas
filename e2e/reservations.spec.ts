import { expect, test, type Page } from "@playwright/test";

import { createOfferScene, createUser, expectNoHorizontalScroll, login, prisma } from "./helpers";

async function reserve(page: Page, offerId: number, quantity = 1) {
  await page.goto(`/pasiulymai/${offerId}`);
  for (let i = 1; i < quantity; i++) await page.getByRole("button", { name: "Didinti kiekį" }).click();
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();
  await expect(page).toHaveURL(/\/rezervacijos\/\d+\/apmoketi$/);
  return Number(page.url().match(/rezervacijos\/(\d+)/)![1]);
}

async function payWith(page: Page, card?: string) {
  if (card) await page.getByLabel("Kortelės numeris").fill(card);
  await page.getByRole("button", { name: /^Mokėti / }).click();
}

test("TS17 rezervavimas → apmokėjimas → kodas ir „Mano rezervacijos“", async ({ page }) => {
  const { offer } = await createOfferScene();
  const client = await createUser("CLIENT");
  await login(page, client.email);
  const id = await reserve(page, offer.id, 2);

  await expect(page.getByRole("heading", { name: "Apmokėjimas" })).toBeVisible();
  await expect(page.getByText(/Rezervacija galioja dar 0\d:\d\d/)).toBeVisible();
  const summary = page.getByTestId("reservation-summary");
  await expect(summary).toContainText(`${offer.title} × 2`);
  await expect(summary).toContainText("7,00 €");
  await expectNoHorizontalScroll(page);

  await payWith(page);
  await expect(page.getByRole("heading", { name: "Rezervacija apmokėta" })).toBeVisible();
  const code = (await page.getByTestId("pickup-code").textContent())!.trim();
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  const r = await prisma.reservation.findUniqueOrThrow({ where: { id } });
  expect(r).toMatchObject({ status: "PAID", pickupCode: code });
  expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).remainingQuantity).toBe(3);
  await expect.poll(() => prisma.testEmail.count({ where: { to: client.email, text: { contains: code } } })).toBe(1);

  await page.getByRole("link", { name: "Mano rezervacijos" }).last().click();
  await expect(page).toHaveURL(/\/rezervacijos$/);
  const row = page.getByTestId("reservation-row").filter({ visible: true, hasText: offer.title });
  await expect(row).toContainText("Apmokėta");
  await expect(row).toContainText("7,00 €");
  await row.getByRole("button", { name: "Rodyti kodą" }).click();
  await expect(page.getByRole("dialog").getByTestId("pickup-code")).toHaveText(code);
  // D2 4.4: kodo lange – pasiūlymas, kiekis, restoranas, adresas ir atsiėmimo laikas
  const details = page.getByRole("dialog").getByTestId("pickup-code-details");
  await expect(details).toContainText(`${offer.title} × 2`);
  await expect(details).toContainText("Gedimino pr.");
});

test("TS18 kiekio nepakanka – pranešimas, rezervacija nesukurta", async ({ page }) => {
  const { offer } = await createOfferScene({ remainingQuantity: 2 });
  const client = await createUser("CLIENT");
  await login(page, client.email);
  await page.goto(`/pasiulymai/${offer.id}`);
  await page.getByRole("button", { name: "Didinti kiekį" }).click();
  // Kol klientas galvojo, kitas nupirko vieną porciją
  await prisma.offer.update({ where: { id: offer.id }, data: { remainingQuantity: 1 } });
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();
  await expect(page.getByText("Likusio kiekio nepakanka. Pasirinkite mažesnį kiekį.")).toBeVisible();
  await expect(page.getByText("Liko: 1")).toBeVisible();
  expect(await prisma.reservation.count({ where: { clientId: client.id } })).toBe(0);
});

test("TS21 „Atšaukti“ apmokėjimo lange → FAILED, kiekis grįžta", async ({ page }) => {
  const { offer } = await createOfferScene();
  const client = await createUser("CLIENT");
  await login(page, client.email);
  const id = await reserve(page, offer.id, 3);
  await page.getByRole("button", { name: "Atšaukti" }).click();
  await expect(page).toHaveURL(new RegExp(`/pasiulymai/${offer.id}$`));
  await expect(page.getByText("Liko: 5")).toBeVisible();
  expect((await prisma.reservation.findUniqueOrThrow({ where: { id } })).status).toBe("FAILED");
});

test("TS22 atmesta kortelė → rezervacija nebegalioja", async ({ page }) => {
  const { offer } = await createOfferScene();
  const client = await createUser("CLIENT");
  await login(page, client.email);
  const id = await reserve(page, offer.id);
  await payWith(page, "4000 0000 0000 0002");
  await expect(page.getByRole("heading", { name: "Rezervacija nebegalioja" })).toBeVisible();
  expect((await prisma.reservation.findUniqueOrThrow({ where: { id } })).status).toBe("FAILED");
  await page.getByRole("link", { name: "Grįžti į pasiūlymą" }).click();
  await expect(page.getByText("Liko: 5")).toBeVisible();
});

test("TS25 kliento atšaukimas „Mano rezervacijose“ – pinigai grąžinami", async ({ page }) => {
  const { offer } = await createOfferScene();
  const client = await createUser("CLIENT");
  await login(page, client.email);
  await reserve(page, offer.id);
  await payWith(page);
  await expect(page.getByRole("heading", { name: "Rezervacija apmokėta" })).toBeVisible();

  await page.goto("/rezervacijos?rodyti=aktyvios");
  const row = page.getByTestId("reservation-row").filter({ visible: true, hasText: offer.title });
  await row.getByRole("button", { name: "Atšaukti" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("3,50 € grąžinta");
  await dialog.getByRole("button", { name: "Atšaukti rezervaciją" }).click();
  await expect(page.getByText("Rezervacija atšaukta. Pinigai grąžinami.")).toBeVisible();
  await expect(page.getByTestId("reservation-row").filter({ visible: true, hasText: offer.title })).toHaveCount(0);
  await page.getByRole("link", { name: "Istorija" }).click();
  await expect(page.getByTestId("reservation-row").filter({ visible: true, hasText: offer.title })).toContainText(
    "Atšaukta (grąžinta)",
  );
  expect((await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } })).remainingQuantity).toBe(5);
});

test("TS26 darbuotojas atšaukia pasiūlymą – apmokėta rezervacija atšaukiama su grąžinimu", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const { offer, staff } = await createOfferScene();
  const client = await createUser("CLIENT");
  await login(page, client.email);
  await reserve(page, offer.id, 2);
  await payWith(page);
  await expect(page.getByRole("heading", { name: "Rezervacija apmokėta" })).toBeVisible();

  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  await login(staffPage, staff.email);
  const row = staffPage.getByTestId("offer-row").filter({ hasText: offer.title });
  await expect(row).toContainText("3 / 5");
  await row.getByRole("button", { name: "Atšaukti" }).click();
  const dialog = staffPage.getByRole("dialog");
  await expect(dialog).toContainText("Bus atšauktos 1 apmokėta rezervacija ir grąžinti pinigai");
  await dialog.getByLabel("Priežastis *").fill("Sugedo krosnis");
  await dialog.getByRole("button", { name: "Atšaukti pasiūlymą" }).click();
  await expect(row).toContainText("Atšauktas");
  await staffContext.close();

  await page.goto("/rezervacijos");
  await expect(page.getByTestId("reservation-row").filter({ visible: true, hasText: offer.title })).toContainText(
    "Atšaukta (grąžinta)",
  );
  await expect
    .poll(() => prisma.notification.count({ where: { recipientId: client.id, type: "OFFER_CANCELLED" } }))
    .toBe(1);
});
