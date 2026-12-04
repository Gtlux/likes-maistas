import { expect, test } from "@playwright/test";

import { createOfferScene, createUser, expectNoHorizontalScroll, login, prisma } from "./helpers";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = () =>
  Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

/** Apmokėta rezervacija tiesiai DB (mokėjimo eiga tikrinama reservations.spec.ts). */
async function paidReservation(offerId: number, clientId: number, quantity: number, amount: number) {
  const code = randomCode();
  const r = await prisma.reservation.create({
    data: {
      clientId,
      offerId,
      quantity,
      amount,
      status: "PAID",
      pickupCode: code,
      expiresAt: new Date(),
      paidAt: new Date(),
      payment: {
        create: { amount, providerOperationId: `pi_fake_e2e_${code}_${Date.now()}`, status: "SUCCEEDED" },
      },
    },
  });
  return { id: r.id, code };
}

/** Šiandienos pasiūlymas: atsiėmimas jau prasidėjo ir truks dar 2 val. */
const todayOffer = () => ({
  quantity: 10,
  remainingQuantity: 7,
  discountPrice: 3.5,
  pickupStart: new Date(Date.now() - 60_000),
  pickupEnd: new Date(Date.now() + 2 * 3600_000),
});

test("TS28 kodo patikrinimas: neteisingas → klaida, teisingas → išdavimas ir išmoka", async ({ page }) => {
  const { staff, offer } = await createOfferScene(todayOffer());
  const client = await createUser("CLIENT", { name: "Jonas Petraitis" });
  const { id, code } = await paidReservation(offer.id, client.id, 2, 7);

  await login(page, staff.email);
  await page
    .getByRole("navigation", { name: "Šoninis meniu" })
    .getByRole("link", { name: "Kodo patikrinimas" })
    .click();
  await expect(page.getByRole("heading", { name: "Atsiėmimo kodo patikrinimas" })).toBeVisible();
  const today = page.getByTestId("today-reservations");
  await expect(today.getByRole("row", { name: new RegExp(code) })).toContainText("Apmokėta");
  await expectNoHorizontalScroll(page);

  const input = page.getByLabel("Įveskite kliento atsiėmimo kodą");
  await input.fill("ab1");
  await page.getByRole("button", { name: "Patikrinti" }).click();
  await expect(page.getByText("Kodą sudaro 6 raidės arba skaitmenys.")).toBeVisible();
  await input.fill(code === "ZZZZZZ" ? "YYYYYY" : "ZZZZZZ");
  await page.getByRole("button", { name: "Patikrinti" }).click();
  await expect(page.getByText("Kodas neteisingas. Patikrinkite ir įveskite dar kartą.")).toBeVisible();

  await input.fill(code.toLowerCase());
  await page.getByRole("button", { name: "Patikrinti" }).click();
  const result = page.getByTestId("pickup-result");
  await expect(result.getByRole("heading", { name: "Kodas galioja" })).toBeVisible();
  await expect(result).toContainText("Jonas Petraitis");
  await expect(result).toContainText(offer.title);
  await expect(result).toContainText("7,00 €");
  await expectNoHorizontalScroll(page);

  await result.getByRole("button", { name: "Patvirtinti išdavimą" }).click();
  await expect(page.getByText("Išdavimas patvirtintas.")).toBeVisible();
  await expect(today.getByRole("row", { name: new RegExp(code) })).toContainText("Įvykdyta");
  const r = await prisma.reservation.findUniqueOrThrow({ where: { id }, include: { payment: true } });
  expect(r.status).toBe("COMPLETED");
  expect(r.payment).toMatchObject({ payoutStatus: "PAID" });
  expect(Number(r.payment!.commission)).toBe(0.7);

  // Tas pats kodas antrą kartą
  await input.fill(code);
  await page.getByRole("button", { name: "Patikrinti" }).click();
  await expect(page.getByText("Šis kodas jau panaudotas – užsakymas išduotas.")).toBeVisible();
});

test("TS40 dienos suvestinė: kiekiai ir pajamos", async ({ page }) => {
  const { staff, offer } = await createOfferScene(todayOffer());
  const client = await createUser("CLIENT");
  const done = await paidReservation(offer.id, client.id, 2, 7);
  await prisma.reservation.update({ where: { id: done.id }, data: { status: "COMPLETED", pickedUpAt: new Date() } });
  const cancelled = await paidReservation(offer.id, client.id, 1, 3.5);
  await prisma.reservation.update({ where: { id: cancelled.id }, data: { status: "CANCELLED" } });
  await paidReservation(offer.id, client.id, 1, 3.5);

  await login(page, staff.email);
  await page.getByRole("navigation", { name: "Šoninis meniu" }).getByRole("link", { name: "Dienos suvestinė" }).click();
  await expect(page.getByRole("heading", { name: "Dienos suvestinė" })).toBeVisible();
  await expect(page.getByTestId("summary-sold")).toContainText("3");
  await expect(page.getByTestId("summary-pickedUp")).toContainText("2");
  await expect(page.getByTestId("summary-noShow")).toContainText("0");
  await expect(page.getByTestId("summary-cancelled")).toContainText("1");
  await expect(page.getByTestId("summary-revenue")).toContainText("7,00 €");
  await expect(page.getByRole("row", { name: new RegExp(offer.title) }).first()).toContainText("7,00 €");
  await expect(
    page.getByTestId("summary-reservations").getByRole("row", { name: new RegExp(done.code) }),
  ).toContainText("Įvykdyta");
  await expectNoHorizontalScroll(page);

  // Kita diena – tuščia
  await page.getByLabel("Data").fill("2020-01-15");
  await page.getByRole("button", { name: "Rodyti" }).click();
  await expect(page).toHaveURL(/data=2020-01-15/);
  await expect(page.getByText("Šią dieną pasiūlymų nebuvo.")).toBeVisible();
  await expect(page.getByTestId("summary-revenue")).toContainText("0,00 €");
});
