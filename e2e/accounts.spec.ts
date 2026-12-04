import { expect, test } from "@playwright/test";

import {
  createUser,
  expectNoHorizontalScroll,
  linkFromLastEmail,
  login,
  PASSWORD,
  prisma,
  uniqueEmail,
} from "./helpers";

test("TS01 registracija → patvirtinimo laiškas → prisijungimas", async ({ page }) => {
  const email = uniqueEmail("registracija");
  await page.goto("/registracija");
  await expectNoHorizontalScroll(page);
  await page.getByLabel("Vardas").fill("Ona Onaitė");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Telefono numeris").fill("+370 612 34567");
  await page.getByLabel("Slaptažodis", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Pakartokite slaptažodį").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registruotis" }).click();
  await expect(page.getByText("Patikrinkite el. paštą")).toBeVisible();

  // Prisijungti dar negalima (TS03)
  await page.goto("/prisijungti");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Slaptažodis").fill(PASSWORD);
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page.getByText("El. paštas dar nepatvirtintas")).toBeVisible();
  await expect(page.getByRole("button", { name: "Siųsti patvirtinimo laišką dar kartą" })).toBeVisible();

  await page.goto(await linkFromLastEmail(email));
  await expect(page.getByText("El. paštas patvirtintas")).toBeVisible();
  await page.getByRole("link", { name: "Prisijungti" }).last().click();
  await login(page, email);
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Ona Onaitė")).toBeVisible();
});

test("TS02 registracijos klaidos rodomos prie laukų", async ({ page }) => {
  const existing = await createUser();
  await page.goto("/registracija");
  await page.getByRole("button", { name: "Registruotis" }).click();
  await expect(page.getByText("Įveskite bent 2 simbolius.")).toBeVisible();
  await expect(page.getByText("Reikia sutikti su naudojimosi taisyklėmis")).toBeVisible();

  // Užimtas el. paštas tikrinamas serveryje
  await page.getByLabel("Vardas").fill("Jonas");
  await page.getByLabel("El. paštas").fill(existing.email);
  await page.getByLabel("Telefono numeris").fill("+37061234567");
  await page.getByLabel("Slaptažodis", { exact: true }).fill("trumpas");
  await page.getByLabel("Pakartokite slaptažodį").fill("trumpas");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registruotis" }).click();
  await expect(page.getByText("Slaptažodis turi būti ne trumpesnis nei 8 simboliai.")).toBeVisible();
  await page.getByLabel("Slaptažodis", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Pakartokite slaptažodį").fill(PASSWORD);
  await page.getByRole("button", { name: "Registruotis" }).click();
  await expect(page.getByText("Šis el. paštas jau užregistruotas.")).toBeVisible();
});

test("neteisingas slaptažodis – klaidos pranešimas", async ({ page }) => {
  const user = await createUser();
  await page.goto("/prisijungti");
  await page.getByLabel("El. paštas").fill(user.email);
  await page.getByLabel("Slaptažodis").fill("neteisingas");
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page.getByText("Neteisingas el. paštas arba slaptažodis.")).toBeVisible();
});

test("TS05 slaptažodžio atkūrimas", async ({ page }) => {
  const user = await createUser();
  await page.goto("/prisijungti");
  await page.getByRole("link", { name: "Pamiršote slaptažodį?" }).click();
  await expect(page).toHaveURL(/\/atkurti$/);
  await page.getByLabel("El. paštas").fill(user.email);
  await page.getByRole("button", { name: "Siųsti nuorodą" }).click();
  await expect(page.getByText("išsiuntėme slaptažodžio atkūrimo nuorodą")).toBeVisible();
  await page.goto(await linkFromLastEmail(user.email));
  await page.getByLabel("Naujas slaptažodis").fill("Naujas1234");
  await page.getByLabel("Pakartokite slaptažodį").fill("Naujas1234");
  await page.getByRole("button", { name: "Išsaugoti slaptažodį" }).click();
  await expect(page).toHaveURL(/\/prisijungti/);
  await login(page, user.email, "Naujas1234");
});

test("TS39 svečias nukreipiamas prisijungti, klientas – neįleidžiamas į /admin", async ({ page }) => {
  await page.goto("/rezervacijos");
  await expect(page).toHaveURL(/\/prisijungti\?next=%2Frezervacijos/);
  const user = await createUser();
  await page.getByLabel("El. paštas").fill(user.email);
  await page.getByLabel("Slaptažodis").fill(PASSWORD);
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page).toHaveURL(/\/rezervacijos$/);
  await page.goto("/admin/vartotojai");
  await expect(page).toHaveURL("/");
  await page.goto("/restoranas/pasiulymai");
  await expect(page).toHaveURL("/");
});

test("TS06–TS07 paskyros keitimas ir ištrynimas", async ({ page }) => {
  const user = await createUser();
  await login(page, user.email);
  await page.getByRole("link", { name: "Paskyra" }).click();
  await expectNoHorizontalScroll(page);
  await page.getByLabel("Vardas").fill("Pakeistas Vardas");
  await page.getByRole("button", { name: "Išsaugoti pakeitimus" }).click();
  await expect(page.getByText("Pakeitimai išsaugoti.")).toBeVisible();
  await expect(page.getByRole("banner").getByText("Pakeistas Vardas")).toBeVisible();

  await page.getByRole("button", { name: "Ištrinti paskyrą" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Slaptažodis").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Ištrinti" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Prisijungti" })).toBeVisible();
  const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  expect(after.email).toBe(`deleted-${user.id}@invalid`);
});
