import { expect, test, type Page } from "@playwright/test";

import {
  createUser,
  expectNoHorizontalScroll,
  linkFromLastEmail,
  login,
  PASSWORD,
  prisma,
  uniqueEmail,
} from "./helpers";

async function registerRestaurant(page: Page, name: string, email: string) {
  await page.goto("/registracija/restoranas");
  await expectNoHorizontalScroll(page);
  await page.getByLabel("Restorano pavadinimas").fill(name);
  await page.getByLabel("Įmonės kodas").fill("304123456");
  await page.getByLabel("Tipas").selectOption({ label: "Kepykla" });
  await page.getByLabel("Telefonas").fill("+370 600 00000");
  await page.getByLabel("Adresas").fill("Gedimino pr. 5, Vilnius");
  await page.getByLabel("VMVT registracijos nr.").fill("LT 13-00-000");
  await page.getByLabel("Profilio pavadinimas").fill(name);
  await page.getByLabel("El. paštas (prisijungimui)").fill(email);
  await page.getByLabel("Slaptažodis", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Pakartokite slaptažodį").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Pateikti registraciją" }).click();
  await expect(page.getByText("Patvirtinkite el. paštą")).toBeVisible();
}

async function logout(page: Page) {
  // Užvesta pelė sustabdo pranešimo (toast) laikmatį; siauram ekrane jis dengia antraštę su mygtuku
  await page.mouse.move(1, (page.viewportSize()?.height ?? 600) - 1);
  await page.getByRole("button", { name: "Atsijungti" }).click();
  await expect(page.getByRole("link", { name: "Prisijungti" })).toBeVisible();
}

test("TS08–TS09, TS11–TS12 registracija → patvirtinimas → duomenys ir išmokų sąskaita", async ({ page }) => {
  // Ilgas scenarijus su keliais prisijungimais
  test.setTimeout(90_000);
  const name = `Kepykla E2E ${Date.now()}`;
  const email = uniqueEmail("restoranas");
  const admin = await createUser("ADMIN");

  await registerRestaurant(page, name, email);

  // Kol el. paštas nepatvirtintas, administratorius registracijos nemato (TS08)
  await login(page, admin.email);
  await expect(page).toHaveURL(/\/admin\/restoranai/);
  await expect(page.getByRole("link", { name })).toHaveCount(0);
  await logout(page);

  await page.goto(await linkFromLastEmail(email));
  await expect(page.getByText("El. paštas patvirtintas")).toBeVisible();

  // Restoranas prisijungia – mato laukimo pranešimą, duomenų keisti negali
  await login(page, email);
  await expect(page.getByText("Registracija laukia administratoriaus patvirtinimo")).toBeVisible();
  await logout(page);

  // Administratorius patvirtina (TS09)
  await login(page, admin.email);
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Patvirtinti" }).click();
  await expect(page.getByText("Registracija patvirtinta, restoranui išsiųstas laiškas.")).toBeVisible();
  await page.getByRole("link", { name: "Patvirtinti", exact: true }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();
  await logout(page);
  const mail = await prisma.testEmail.findFirstOrThrow({ where: { to: email }, orderBy: { id: "desc" } });
  expect(mail.subject).toBe("Registracija patvirtinta");

  // Restorano duomenys ir išmokų sąskaita (TS11, TS12)
  await login(page, email);
  await page
    .getByRole("navigation", { name: "Šoninis meniu" })
    .getByRole("link", { name: "Restorano duomenys" })
    .click();
  await expect(page.getByText("kol išmokų sąskaita neįvesta, pasiūlymų skelbti negalima")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Susieti Stripe paskyrą" }).click();
  await expect(page.getByText("Išmokų sąskaita susieta.")).toBeVisible();
  await expect(page.getByText("Susieta", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Stripe Connect sąskaitos ID")).toHaveValue(/^acct_fake_/);

  await page.getByLabel("Adresas").fill("Pilies g. 1, Vilnius");
  await page.getByLabel("Priminimo laikas").fill("17:30");
  await page.getByRole("button", { name: "Išsaugoti pakeitimus" }).click();
  await expect(page.getByText("Restorano duomenys išsaugoti.")).toBeVisible();
  const user = await prisma.user.findUniqueOrThrow({ where: { email }, include: { restaurant: true } });
  expect(user.restaurant).toMatchObject({ address: "Pilies g. 1, Vilnius", reminderTime: "17:30" });
});

test("TS09–TS10 atmetimas su priežastimi ir pakartotinė registracija", async ({ page }) => {
  test.setTimeout(60_000);
  const name = `Kavinė E2E ${Date.now()}`;
  const email = uniqueEmail("atmestas");
  const admin = await createUser("ADMIN");
  await registerRestaurant(page, name, email);
  await page.goto(await linkFromLastEmail(email));

  await login(page, admin.email);
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Atmesti" }).click();
  await expect(page.getByText("Per trumpa reikšmė.")).toBeVisible();
  await page.getByLabel("Atmetimo priežastis (privaloma atmetant)").fill("Neteisingas VMVT numeris");
  await page.getByRole("button", { name: "Atmesti" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Neteisingas VMVT numeris")).toBeVisible();
  await dialog.getByRole("button", { name: "Atmesti" }).click();
  await expect(page.getByText("Registracija atmesta, restoranui išsiųstas laiškas.")).toBeVisible();
  await logout(page);

  // Pakartotinė registracija tuo pačiu el. paštu (TS10)
  await registerRestaurant(page, `${name} 2`, email);
  expect(await prisma.restaurant.count({ where: { name } })).toBe(0);
  expect(await prisma.restaurant.count({ where: { name: `${name} 2`, status: "PENDING" } })).toBe(1);
});
