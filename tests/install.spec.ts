import { expect, test } from "@playwright/test";

test("the install page offers browser installation and platform guides", async ({ page }) => {
  await page.goto("/en/download");
  await expect(page.getByRole("heading", { name: "Install the app" })).toBeVisible();

  for (const name of ["Android", "iPhone / iPad", "Windows", "macOS", "Linux"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/apple-touch-icon.png");
  const manifest = await (await page.request.get("/manifest.json")).json();
  expect(manifest).toMatchObject({ id: "/ar", start_url: "/", scope: "/", display: "standalone" });

  await expect(async () => {
    await page.evaluate(() => {
      const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {},
        userChoice: Promise.resolve({ outcome: "accepted" }),
      });
      window.dispatchEvent(event);
    });
    await expect(page.getByRole("button", { name: "Install from browser" })).toBeVisible({ timeout: 250 });
  }).toPass();
  await page.getByRole("button", { name: "Install from browser" }).click();
  await expect(page.getByRole("status")).toHaveText("The app is installed.");
});

test("offline navigation shows the connection page and caches no patient content", async ({ page, context }) => {
  await page.goto("/en/download");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const cachedPaths = await page.evaluate(async () => {
    const names = await caches.keys();
    const requests = await Promise.all(names.filter((name) => name.startsWith("family-health-cache-"))
      .map(async (name) => (await caches.open(name)).keys()));
    return requests.flat().map((request) => new URL(request.url).pathname);
  });
  expect(cachedPaths).toEqual(["/app-offline.html"]);

  await context.setOffline(true);
  await page.goto("/en/portal?offline=1");
  await expect(page.getByRole("heading", { name: "Family Health is offline" })).toBeVisible();
  await context.setOffline(false);
  await page.locator('section[lang="en"]').getByRole("link", { name: "Open Family Health" }).click();
  await expect(page).toHaveURL(/\/en$/);
});
