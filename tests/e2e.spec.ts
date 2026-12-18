import { test, expect } from "@playwright/test";

test.describe("Family Health (صحة الأسرة) Platform E2E Suite", () => {
  test("1. Home opens the medical directory and records workspace", async ({ page }) => {
    await page.goto("/ar");
    await expect(page).toHaveTitle(/صحة الأسرة/);
    await expect(page.getByRole("heading", { name: "دليلك الشامل للخدمات الطبية" })).toBeVisible();
    await expect(page.getByRole("link", { name: "سجل المريض" }).first()).toBeVisible();
    await expect(page.locator("footer")).toHaveCount(0);
  });

  test("2. Language switching preserves page and search and mirrors direction", async ({ page }) => {
    await page.goto("/ar/directory?q=Tarek&category=doctors");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.getByRole("button", { name: "English", exact: true }).filter({ visible: true }).click();
    await page.waitForURL("**/en/directory?q=Tarek&category=doctors");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByPlaceholder("Search doctor, clinic, specialty or location...")).toHaveValue("Tarek");
    await page.getByRole("button", { name: "العربية", exact: true }).filter({ visible: true }).click();
    await page.waitForURL("**/ar/directory?q=Tarek&category=doctors");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  });

  test("App screens fit both languages without horizontal overflow", async ({ page }) => {
    for (const locale of ["ar", "en"]) {
      for (const path of ["", "/directory", "/access", "/login", "/recover", "/providers/dr-tarek-el-banna", "/companies", "/download"]) {
        await page.goto(`/${locale}${path}`);
        await expect(page.locator("main")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    }
  });

  test("3. Directory search and category filter bar interactively filters providers", async ({ page }) => {
    await page.goto("/ar/directory");

    // Verify initial provider count
    await expect(page.getByText("مقدمو الخدمة المعتمدون")).toBeVisible();

    // Click 'أطباء' filter
    const doctorsBtn = page.getByRole("button", { name: "أطباء", exact: true });
    await doctorsBtn.click();

    // Verify sub-specialties appear and click 'عظام'
    const orthopedicsBtn = page.getByRole("button", { name: "عظام", exact: true });
    await expect(orthopedicsBtn).toBeVisible();
    await orthopedicsBtn.click();

    // Verify filtered card
    await expect(page.getByText("مركز النخبة لجراحة العظام والمفاصل")).toBeVisible();
  });

  test("Provider listings show contact details without a booking form", async ({ page }) => {
    await page.goto("/ar/providers/dr-tarek-el-banna");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "تواصل عبر واتساب" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("Home shortcuts open surgery and nursing filters", async ({ page }) => {
    await page.goto("/ar");
    await page.getByRole("link", { name: "الجراحة", exact: true }).click();
    await expect(page.getByRole("button", { name: "جراحة", exact: true })).toBeVisible();
    await expect(page.getByText(/يوسف نبيل/).first()).toBeVisible();
    await page.goto("/ar/directory?category=nursing");
    await expect(page.getByRole("button", { name: "الخدمات التمريضية", exact: true })).toBeVisible();
  });

  test("Company filters and both support numbers are available", async ({ page }) => {
    await page.goto("/ar/companies");
    await expect(page.getByRole("link", { name: "مستلزمات العلاج الكيماوي" })).toBeVisible();
    await page.goto("/ar/download");
    await expect(page.locator('a[href="tel:01004315212"]').first()).toBeVisible();
    await expect(page.locator('a[href="tel:01117945122"]').first()).toBeVisible();
  });

  test("Patient records require sign-in and public card verification is retired", async ({ page }) => {
    await page.goto("/ar/portal");
    await expect(page).toHaveURL(/\/ar\/login/);
    const response = await page.goto("/ar/verify/FH-2025-998877");
    expect(response?.status()).toBe(404);
  });
});
