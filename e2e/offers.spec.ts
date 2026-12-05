import { expect, test } from "@playwright/test";
import sharp from "sharp";

import {
  createRestaurantUser,
  createUser,
  expectNoHorizontalScroll,
  localInput,
  login,
  prisma,
  uniqueLocation,
} from "./helpers";

test("TS13 pasiūlymo paskelbimas su peržiūra ir nuotrauka, redagavimas ir atšaukimas", async ({ page }) => {
  test.setTimeout(90_000);
  const user = await createRestaurantUser({ name: `Kepykla ${Date.now()}`, payoutAccountId: "acct_fake_e2e" });
  const title = `Kepinių rinkinys ${Date.now()}`;
  await login(page, user.email);
  await expect(page).toHaveURL(/\/restoranas\/pasiulymai$/);
  await expect(page.getByRole("link", { name: "Pasiūlymai", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "+ Naujas pasiūlymas" }).click();
  await expect(page.getByRole("heading", { name: "Naujas pasiūlymas" })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Naršyklės validacija (PR6)
  await page.getByRole("button", { name: "Paskelbti" }).click();
  await expect(page.getByText("Pažymėkite alergenus arba „Nėra“.")).toBeVisible();
  await expect(page.getByText("Privalomas laukas.").first()).toBeVisible();

  await page.getByLabel("Pavadinimas *").fill(title);
  await page.getByLabel("Aprašymas *").fill("Šios dienos kepiniai");
  await page.getByRole("button", { name: "Gliutenas" }).click();
  await page.getByRole("button", { name: "Pienas" }).click();
  await page.getByLabel("Kiekis *").fill("10");
  await page.getByLabel("Pradinė kaina, € *").fill("8,00");
  await page.getByLabel("Kaina su nuolaida, € *").fill("9,00");
  await page.getByLabel("Atsiėmimo pradžia *").fill(localInput(1, "18:00"));
  await page.getByLabel("Atsiėmimo pabaiga *").fill(localInput(1, "20:00"));
  await page.getByRole("button", { name: "Paskelbti" }).click();
  await expect(page.getByText("Kaina su nuolaida turi būti mažesnė už pradinę.")).toBeVisible();
  await page.getByLabel("Kaina su nuolaida, € *").fill("3,50");

  // Peržiūra, kaip matys klientai
  const preview = page.getByTestId("offer-preview");
  await expect(preview).toContainText(title);
  await expect(preview).toContainText("3,50 €");
  await expect(preview).toContainText("Liko: 10");
  await expect(preview).toContainText("rytoj 18:00–20:00");

  // Nuotrauka
  const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#c08040" } })
    .png()
    .toBuffer();
  await page
    .getByLabel("Nuotrauka", { exact: true })
    .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
  await expect(preview.locator("img")).toHaveAttribute("src", /\/api\/nuotraukos\/restoranai\/\d+\/.+\.webp$/);
  const src = await preview.locator("img").getAttribute("src");
  const photo = await page.request.get(src!);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/webp");

  await page.getByRole("button", { name: "Paskelbti" }).click();
  await expect(page).toHaveURL(/\/restoranas\/pasiulymai$/);
  await expect(page.getByText("Pasiūlymas paskelbtas.")).toBeVisible();
  const row = page.getByTestId("offer-row").filter({ hasText: title });
  await expect(row).toContainText("10 / 10");
  await expect(row).toContainText("Aktyvus");

  // Redagavimas
  await row.getByRole("link", { name: "Redaguoti" }).click();
  await expect(page.getByLabel("Pavadinimas *")).toHaveValue(title);
  await expect(page.getByLabel("Pradinė kaina, € *")).toHaveValue("8,00");
  await page.getByLabel("Kiekis *").fill("12");
  await page.getByRole("button", { name: "Išsaugoti" }).click();
  await expect(page).toHaveURL(/\/restoranas\/pasiulymai$/);
  await expect(row).toContainText("12 / 12");

  // Atšaukimas su priežastimi ir pasekmėmis (PN5)
  await row.getByRole("button", { name: "Atšaukti" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Rezervacijų nėra");
  await dialog.getByRole("button", { name: "Atšaukti pasiūlymą" }).click();
  await expect(dialog.getByText("Privalomas laukas.")).toBeVisible();
  await dialog.getByLabel("Priežastis *").fill("Baigėsi produktai");
  await dialog.getByRole("button", { name: "Atšaukti pasiūlymą" }).click();
  await expect(page.getByText("Pasiūlymas atšauktas.")).toBeVisible();
  await expect(row).toContainText("Atšauktas");
  await expect(row.getByRole("link", { name: "Redaguoti" })).toHaveCount(0);

  await page.getByRole("link", { name: "Atšaukti", exact: true }).click();
  await expect(page).toHaveURL(/busena=atsauktas/);
  await expect(page.getByTestId("offer-row").filter({ hasText: title })).toBeVisible();
});

test("TS12 be išmokų sąskaitos skelbti negalima", async ({ page }) => {
  const user = await createRestaurantUser();
  await login(page, user.email);
  await expect(page.getByText("Pasiūlymus skelbti gali tik patvirtintas restoranas")).toBeVisible();
  await expect(page.getByRole("link", { name: "+ Naujas pasiūlymas" })).toHaveCount(0);
  await page.goto("/restoranas/pasiulymai/naujas");
  await expect(page).toHaveURL(/\/restoranas\/pasiulymai$/);
});

test("TS15–TS16 svečias mato paiešką, pasiūlymą, o rezervuojant nukreipiamas prisijungti", async ({ page }) => {
  test.setTimeout(60_000);
  const loc = uniqueLocation();
  const near = await createRestaurantUser({ name: "Arti kepykla", lat: loc.lat + 0.004, lng: loc.lng });
  const far = await createRestaurantUser({ name: "Toli kavinė", lat: loc.lat + 0.03, lng: loc.lng });
  const pickupStart = new Date(Date.now() + 3600_000);
  const pickupEnd = new Date(Date.now() + 3 * 3600_000);
  const base = {
    description: "Šviežia",
    allergens: "GLUTEN,MILK",
    pickupStart,
    pickupEnd,
    quantity: 5,
    remainingQuantity: 4,
  };
  const nearOffer = await prisma.offer.create({
    data: {
      ...base,
      restaurantId: near.restaurantId!,
      title: "Artimas rinkinys",
      originalPrice: 8,
      discountPrice: 3.5,
    },
  });
  await prisma.offer.create({
    data: { ...base, restaurantId: far.restaurantId!, title: "Tolimas rinkinys", originalPrice: 6, discountPrice: 2 },
  });

  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
  await page.goto(`/?lat=${loc.lat}&lng=${loc.lng}`);
  await expectNoHorizontalScroll(page);
  const cards = page.getByTestId("offer-card");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Artimas rinkinys");
  await expect(cards.first()).toContainText("0,4 km");
  await expect(cards.first()).toContainText("Liko: 4");

  // Didesnis spindulys – abu, pagal atstumą
  await page.getByLabel("Spindulys").selectOption("5");
  await page.getByRole("button", { name: "Ieškoti" }).click();
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("Artimas rinkinys");
  await expect(cards.nth(1)).toContainText("Tolimas rinkinys");

  // Kainos filtras
  await page.getByLabel("Kaina iki").selectOption("2");
  await page.getByRole("button", { name: "Ieškoti" }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Tolimas rinkinys");
  await page.getByLabel("Kaina iki").selectOption("");
  await page.getByRole("button", { name: "Ieškoti" }).click();
  await expect(cards).toHaveCount(2);

  await cards.first().click();
  await expect(page).toHaveURL(new RegExp(`/pasiulymai/${nearOffer.id}\\?`));
  await expect(page.getByRole("heading", { name: "Artimas rinkinys" })).toBeVisible();
  await expect(page.getByText("gliutenas, pienas")).toBeVisible();
  await expect(page.getByText("Arti kepykla · Gedimino pr. 1, Vilnius · 0,4 km")).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Kiekis ir suma
  await page.getByRole("button", { name: "Didinti kiekį" }).click();
  await expect(page.getByText("Iš viso: 7,00 €")).toBeVisible();

  // TS16: rezervuojant svečias nukreipiamas prisijungti ir grąžinamas atgal
  await page.getByRole("link", { name: "Rezervuoti ir apmokėti" }).click();
  await expect(page).toHaveURL(/\/prisijungti\?next=/);
  const client = await createUser("CLIENT");
  await page.getByLabel("El. paštas").fill(client.email);
  await page.getByLabel("Slaptažodis").fill("Slaptas123");
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page).toHaveURL(new RegExp(`/pasiulymai/${nearOffer.id}`));
  await expect(page.getByRole("button", { name: "Rezervuoti ir apmokėti" })).toBeVisible();
});

test("neegzistuojantis pasiūlymas – 404", async ({ page }) => {
  const res = await page.goto("/pasiulymai/999999999");
  expect(res?.status()).toBe(404);
});

// Service worker pats siunčia kitų domenų užklausas, o jų `page.route` neperima: perkrovus puslapį plytelės būtų
// kraunamos iš tikro OSM ir PT5 gedimo imitacija neveiktų (CI turi internetą).
test.describe("be service worker", () => {
  test.use({ serviceWorkers: "block" });

  test("IR6 sąrašo ir žemėlapio perjungimas; PT5 neveikiant žemėlapiui rodomas tik sąrašas", async ({
    page,
    isMobile,
  }) => {
    const loc = uniqueLocation();
    const r = await createRestaurantUser({ name: "Žemėlapio kepykla", lat: loc.lat, lng: loc.lng + 0.005 });
    await prisma.offer.create({
      data: {
        restaurantId: r.restaurantId!,
        title: "Žemėlapio rinkinys",
        description: "Šviežia",
        allergens: "NONE",
        quantity: 3,
        remainingQuantity: 3,
        originalPrice: 5,
        discountPrice: 2,
        pickupStart: new Date(Date.now() + 3600_000),
        pickupEnd: new Date(Date.now() + 7200_000),
      },
    });
    const tile = await sharp({ create: { width: 256, height: 256, channels: 3, background: "#e5e7eb" } })
      .png()
      .toBuffer();
    await page.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: tile }),
    );
    await page.goto(`/?lat=${loc.lat}&lng=${loc.lng}`);
    const card = page.getByTestId("offer-card").filter({ hasText: "Žemėlapio rinkinys" });
    const map = page.getByTestId("offers-map");
    await expect(card).toBeVisible();
    if (isMobile) {
      await expect(map).toBeHidden();
      await page.getByRole("button", { name: "Žemėlapis" }).click();
      await expect(card).toBeHidden();
    }
    await expect(map).toBeVisible();
    await expect(map.locator("path.leaflet-interactive")).toHaveCount(2); // vieta + pasiūlymas
    await map.locator("path.leaflet-interactive").nth(1).click({ force: true });
    await expect(map.getByRole("link", { name: "Peržiūrėti" })).toBeVisible();
    if (isMobile) {
      await page.getByRole("button", { name: "Sąrašas" }).click();
      await expect(card).toBeVisible();
    }

    // PT5: plytelės nepasiekiamos – lieka tik sąrašas
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
    await page.reload();
    // Telefone paslėptas žemėlapis plytelių nekrauna – gedimas paaiškėja jį atidarius
    if (isMobile) await page.getByRole("button", { name: "Žemėlapis" }).click();
    await expect(page.getByText("Žemėlapis šiuo metu nepasiekiamas – rodomas tik sąrašas.")).toBeVisible();
    await expect(card).toBeVisible();
    await expect(page.getByRole("button", { name: "Žemėlapis" })).toHaveCount(0);
  });
});
