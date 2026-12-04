import { expect, test, type Page } from "@playwright/test";

import { createOfferScene, createUser, login, logout, prisma } from "./helpers";

// TS42: PWA – manifestas, service worker, darbas be interneto.

const STORE_KEY = "likes-maistas:rezervacijos";

function randomCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
}

/** Laukiama, kol service worker aktyvus ir valdo puslapį. */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve));
    }
  });
}

test("TS42 manifestas ir piktogramos atitinka diegimo reikalavimus", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/manifest.webmanifest");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#2f8a4c");

  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({
    name: "Likusio maisto platforma",
    short_name: "Likęs maistas",
    start_url: "/",
    display: "standalone",
    lang: "lt",
  });
  const sizes = manifest.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}:${i.purpose ?? "any"}`);
  expect(sizes).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]));
  for (const icon of manifest.icons) {
    const img = await request.get(icon.src);
    expect(img.ok()).toBe(true);
    expect(img.headers()["content-type"]).toBe("image/png");
  }
});

test("TS42 service worker užregistruojamas ir neišsaugo API bei asmeninių puslapių", async ({ page }) => {
  await page.goto("/");
  await waitForServiceWorker(page);
  const script = await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.scriptURL);
  expect(new URL(script!).pathname).toBe("/sw.js");

  // Viešas puslapis išsaugomas po apsilankymo, kai SW jau valdo puslapį
  await page.reload();
  await page.goto("/taisykles");
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      for (const req of await (await caches.open(name)).keys()) urls.push(new URL(req.url).pathname);
    }
    return urls;
  });
  expect(cached).toContain("/offline");
  expect(cached).toContain("/taisykles");
  expect(cached.filter((u) => u.startsWith("/api/"))).toEqual([]);
});

test("TS42 be interneto rodomas /offline su apmokėtos rezervacijos kodu; atsijungus kopija išvaloma", async ({
  page,
  context,
}) => {
  const { offer } = await createOfferScene();
  const client = await createUser("CLIENT");
  const code = randomCode();
  await prisma.reservation.create({
    data: {
      clientId: client.id,
      offerId: offer.id,
      quantity: 1,
      amount: 3.5,
      status: "PAID",
      pickupCode: code,
      expiresAt: new Date(),
      paidAt: new Date(),
      payment: {
        create: { amount: 3.5, providerOperationId: `pi_fake_e2e_pwa_${code}_${Date.now()}`, status: "SUCCEEDED" },
      },
    },
  });

  await login(page, client.email);
  await waitForServiceWorker(page);
  await page.goto("/rezervacijos");
  await expect(page.getByText(offer.title).filter({ visible: true })).toBeVisible();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), STORE_KEY)).toContain(code);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Nėra interneto ryšio" })).toBeVisible();
  const saved = page.getByTestId("offline-reservation");
  await expect(saved).toHaveCount(1);
  await expect(saved).toContainText(offer.title);
  await expect(saved).toContainText(code);

  await context.setOffline(false);
  await page.goto("/rezervacijos");
  await logout(page);
  expect(await page.evaluate((k) => localStorage.getItem(k), STORE_KEY)).toBeNull();
});
