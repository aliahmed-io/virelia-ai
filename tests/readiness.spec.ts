import { createHash, randomBytes, randomInt } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { expect, test, type Page } from "@playwright/test";
import { authenticatorCode, encryptAdminSecret } from "../src/lib/admin-mfa";

const dbUrl = process.env.DATABASE_URL;
const enabled = process.env.FH_SYNTHETIC_E2E === "1" && dbUrl &&
  ["127.0.0.1", "localhost"].includes(new URL(dbUrl).hostname);
test.skip(!enabled, "Requires an explicitly enabled disposable loopback database");

async function signIn(page: Page, nationalId: string | null, password: string) {
  if (!nationalId) throw new Error("Patient fixture is missing a National ID");
  await page.goto("/en/login", { waitUntil: "networkidle" });
  await page.locator("[name=nationalId]").fill(nationalId);
  await page.locator("[name=password]").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/portal$/);
}

test("doctor and clinic logins edit only their assigned listing and can be suspended", async ({ page, browser }) => {
  const db = new PrismaClient({ datasourceUrl: dbUrl });
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const managerPage = await context.newPage();
  const adminId = String(randomInt(10 ** 13, 10 ** 14));
  const managerName = `Clinic Staff ${randomBytes(5).toString("hex")}`;
  const adminPassword = randomBytes(18).toString("base64url");
  const managerPassword = randomBytes(6).toString("base64url");
  const secret = randomBytes(20);
  const marker = `staff-${randomBytes(5).toString("hex")}`;
  const admin = await db.user.create({
    data: {
      nationalId: adminId, passwordHash: await bcrypt.hash(adminPassword, 10), membershipNo: adminId,
      role: "ADMIN", fullNameAr: "مسؤول الاختبار", phone: "000",
    },
  });
  try {
    const category = await db.category.findFirstOrThrow();
    const makeListing = (suffix: string) => db.provider.create({
      data: {
        slug: `${marker}-${suffix}`, nameAr: `عيادة ${marker}-${suffix}`, nameEn: `Clinic ${marker}-${suffix}`, categoryId: category.id,
        specialtyTitleAr: "اختبار", specialtyTitleEn: "Fixture", cityAr: "القاهرة", cityEn: "Cairo",
        addressAr: "عنوان تجريبي", addressEn: "Fixture address", bioAr: "", bioEn: "",
        phone: "01012345678", whatsapp: "201012345678", servicesJson: [], discountPercent: 0,
      },
    });
    const owned = await makeListing("assigned");
    const other = await makeListing("unassigned");
    await db.user.update({ where: { id: admin.id }, data: { adminMfaSecret: encryptAdminSecret(secret, admin.id) } });
    await page.goto("/en/login?account=ADMIN", { waitUntil: "networkidle" });
    await page.getByLabel("National ID (14 digits)").fill(adminId);
    await page.getByLabel("Password", { exact: true }).fill(adminPassword);
    await page.getByLabel("Six-digit authenticator code").fill(authenticatorCode(secret, Math.floor(Date.now() / 30_000)));
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/admin$/);
    await page.getByRole("row").filter({ hasText: owned.nameEn }).getByRole("link", { name: "Listing logins" }).click();
    const form = page.getByRole("main").locator("form").first();
    await form.getByLabel("Sign-in name").fill(managerName);
    await form.getByLabel("Password (at least 8 characters)").fill(managerPassword);
    await form.getByRole("button", { name: "Create listing login" }).click();
    await expect(page.getByText("Listing login created.")).toBeVisible();
    expect(await db.user.findUnique({ where: { providerLoginName: managerName.toLowerCase() } }))
      .toMatchObject({ nationalId: null, providerId: owned.id });

    await managerPage.goto("/ar/access");
    await managerPage.getByRole("link", { name: "دخول الأطباء والعيادات" }).click();
    await expect(managerPage.getByRole("heading", { name: "دخول الأطباء والعيادات" })).toBeVisible();
    await expect(managerPage.locator('[name="nationalId"], [name="authenticator"]')).toHaveCount(0);
    await managerPage.locator('[name="name"]').fill(`  ${managerName.toUpperCase().replace(/ /g, "  ")}  `);
    await managerPage.locator('[name="password"]').fill(managerPassword);
    await managerPage.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await expect(managerPage).toHaveURL(/\/ar\/provider$/);
    await expect(managerPage.getByRole("heading", { name: owned.nameAr })).toBeVisible();
    await managerPage.getByLabel("رقم واتساب", { exact: true }).fill("٠١١١٢٣٤٥٦٧٨");
    await managerPage.getByLabel("مواعيد العمل بالإنجليزية").fill("9 am to 5 pm");
    await managerPage.locator('form:has(input[name="whatsapp"])').evaluate((el, providerId) => {
      for (const [name, value] of Object.entries({ providerId, isActive: "false", nameEn: "Unapproved name" })) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        el.appendChild(input);
      }
    }, other.id);
    await managerPage.getByRole("button", { name: "حفظ بيانات الإدراج" }).click();
    await expect(managerPage.getByRole("status").filter({ hasText: "تم حفظ بيانات الإدراج" })).toBeVisible();
    expect(await db.provider.findUnique({ where: { id: owned.id } })).toMatchObject({
      whatsapp: "201112345678", workingHoursEn: "9 am to 5 pm", isActive: true, nameEn: owned.nameEn,
    });
    expect(await db.provider.findUnique({ where: { id: other.id } })).toMatchObject({
      whatsapp: other.whatsapp, workingHoursEn: null, isActive: true,
    });
    await managerPage.goto(`/en/providers/${owned.slug}`);
    await expect(managerPage.getByRole("heading", { name: owned.nameEn, exact: true })).toBeVisible();
    expect(await managerPage.getByRole("main").locator('a[href^="https://wa.me/201112345678"]').count()).toBeGreaterThan(0);

    for (const protectedPath of ["/ar/admin", "/ar/portal"]) {
      await managerPage.goto(protectedPath);
      await expect(managerPage).toHaveURL(/\/ar\/provider$/);
    }
    expect((await managerPage.request.get("/api/patient-documents/fixture")).status()).toBe(401);
    await page.getByRole("button", { name: "Suspend login" }).click();
    await expect(page.getByText("Login suspended and sessions ended.")).toBeVisible();
    await managerPage.goto("/ar/provider");
    await expect(managerPage).toHaveURL(/\/ar\/login\?redirect=/);
    await page.getByRole("button", { name: "Reactivate login" }).click();
    await expect(page.getByText("Login reactivated.")).toBeVisible();
    const replacement = randomBytes(18).toString("base64url");
    const resetForm = page.getByRole("main").locator("form").filter({
      has: page.getByRole("button", { name: "Reset password" }),
    });
    await resetForm.getByLabel("Password (at least 8 characters)").fill(replacement);
    await resetForm.getByRole("button", { name: "Reset password" }).click();
    await expect(page.getByText("Password reset and previous sessions ended.")).toBeVisible();
    await managerPage.locator('[name="name"]').fill(managerName);
    await managerPage.locator('[name="password"]').fill(managerPassword);
    await managerPage.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await expect(managerPage.getByRole("alert").filter({ hasText: "تعذر تسجيل الدخول" })).toBeVisible();
    await managerPage.locator('[name="password"]').fill(replacement);
    await managerPage.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await expect(managerPage).toHaveURL(/\/ar\/provider$/);
  } finally {
    await context.close();
    const manager = await db.user.findUnique({ where: { providerLoginName: managerName.toLowerCase() } });
    await db.accountEvent.deleteMany({ where: { OR: [{ actorId: admin.id }, { actorId: manager?.id ?? "" }] } });
    await db.user.deleteMany({ where: { OR: [{ nationalId: adminId }, { providerLoginName: managerName.toLowerCase() }] } });
    await db.provider.deleteMany({ where: { slug: { startsWith: marker } } });
    await db.$disconnect();
  }
});

test("public visitors can find enrollment, password guidance and recovery in both languages", async ({ page }) => {
  await page.goto("/ar");
  await page.getByRole("link", { name: "حساب جديد أو إضافة طبيب وعيادة" }).click();
  await expect(page.getByRole("heading", { name: "حساب مريض", exact: true })).toBeVisible();
  const provider = page.locator("#provider");
  await expect(provider.getByRole("heading", { name: "إدراج طبيب أو عيادة" })).toBeVisible();
  const whatsApp = await provider.getByRole("link").first().getAttribute("href");
  expect(new URL(whatsApp!).hostname).toBe("wa.me");
  expect(new URL(whatsApp!).searchParams.get("text")).toContain("إدراج طبيب");
  await page.getByRole("link", { name: "لدي حساب بالفعل" }).click();
  await expect(page.getByText("الـ14 رقمًا تخص الرقم القومي فقط.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "نسيت كلمة المرور؟" }).click();
  await expect(page).toHaveURL(/\/ar\/recover$/);
  await page.goto("/en/directory");
  await page.getByRole("link", { name: "Request a doctor or clinic listing" }).click();
  await expect(page).toHaveURL(/\/en\/access#provider$/);
  await page.getByRole("link", { name: "Administrator sign-in" }).click();
  await expect(page).toHaveURL(/\/en\/login\?redirect=/);
  const accountTypes = page.getByRole("navigation", { name: "Account type" });
  await expect(page.getByLabel("Six-digit authenticator code")).toBeVisible();
  await accountTypes.getByRole("link", { name: "Doctor or clinic" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Six-digit authenticator code")).toHaveCount(0);
  await accountTypes.getByRole("link", { name: "Patient" }).click();
  await expect(page.getByLabel("National ID (14 digits)")).toBeVisible();
  await page.getByRole("link", { name: "Request a patient account" }).click();
  await expect(page).toHaveURL(/\/en\/access#patient$/);
});

test("staff can add a clinic and enroll a patient who can sign in with localized digits", async ({ page, browser }) => {
  const db = new PrismaClient({ datasourceUrl: dbUrl });
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const patientPage = await context.newPage();
  const adminId = String(randomInt(10 ** 13, 10 ** 14));
  const patientId = String(randomInt(10 ** 13, 10 ** 14));
  const adminPassword = randomBytes(18).toString("base64url");
  const patientPassword = randomBytes(18).toString("base64url");
  const secret = randomBytes(20);
  const clinicName = `عيادة الاختبار ${randomBytes(5).toString("hex")}`;
  const admin = await db.user.create({
    data: {
      nationalId: adminId, passwordHash: await bcrypt.hash(adminPassword, 10), membershipNo: adminId,
      role: "ADMIN", fullNameAr: "مسؤول الاختبار", phone: "000",
    },
  });
  try {
    await db.user.update({ where: { id: admin.id }, data: { adminMfaSecret: encryptAdminSecret(secret, admin.id) } });
    await page.goto("/en/login?account=ADMIN", { waitUntil: "networkidle" });
    await page.getByLabel("National ID (14 digits)").fill(adminId);
    await page.getByLabel("Password", { exact: true }).fill(adminPassword);
    await page.getByLabel("Six-digit authenticator code").fill(authenticatorCode(secret, Math.floor(Date.now() / 30_000)));
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/admin$/);

    await page.getByRole("button", { name: "Add a doctor or clinic" }).click();
    const modal = page.getByRole("dialog");
    await modal.getByLabel("Facility Name (Arabic)").fill(clinicName);
    await modal.getByLabel("Phone Number").fill("01012345678");
    await modal.getByLabel("Address (Arabic)").fill("عنوان الاختبار");
    await modal.getByLabel("WhatsApp number for booking").fill("invalid");
    await modal.getByRole("button", { name: "Create Facility" }).click();
    await expect(modal.getByRole("alert")).toContainText("Enter an Egyptian mobile number");
    await expect(modal.getByLabel("Facility Name (Arabic)")).toHaveValue(clinicName);
    await modal.getByLabel("WhatsApp number for booking").fill("٠١٠١٢٣٤٥٦٧٨");
    await modal.getByRole("button", { name: "Create Facility" }).click();
    await expect(page.getByRole("status").filter({ hasText: "The provider listing was saved." })).toBeVisible();
    const clinic = await db.provider.findFirstOrThrow({ where: { nameAr: clinicName } });
    expect(clinic.whatsapp).toBe("201012345678");
    expect(clinic.slug).toMatch(/^[a-z0-9-]+$/);
    for (const locale of ["ar", "en"]) {
      await patientPage.goto(`/${locale}/providers/${clinic.slug}`);
      await expect(patientPage.getByRole("heading", { name: clinicName })).toBeVisible();
    }
    await db.provider.update({
      where: { id: clinic.id },
      data: { isActive: false, bioEn: "Existing description", addressEn: "Existing address", isFeatured: true },
    });
    await page.reload();
    await page.getByRole("row").filter({ hasText: clinicName }).getByTitle("Edit", { exact: true }).click();
    await modal.getByLabel("Phone Number").fill("01087654321");
    await modal.getByRole("button", { name: "Update Facility" }).click();
    await expect(page.getByRole("status").filter({ hasText: "The provider listing was saved." })).toBeVisible();
    expect(await db.provider.findUnique({ where: { id: clinic.id } })).toMatchObject({
      isActive: false, bioEn: "Existing description", addressEn: "Existing address", isFeatured: true, phone: "01087654321",
    });
    expect((await patientPage.goto(`/en/providers/${clinic.slug}`))?.status()).toBe(404);

    await page.getByRole("button", { name: "Create a patient account" }).click();
    await modal.getByLabel("Full Name (Arabic)").fill("مريض الاختبار");
    const arabicId = patientId.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩".charAt(Number(digit)));
    await modal.getByLabel("National ID (14 Digits)", { exact: true }).fill(`${arabicId.slice(0, 7)} ${arabicId.slice(7)}`);
    await modal.getByLabel("Phone Number").fill("01012345678");
    await modal.getByLabel("Separate password").fill(patientPassword);
    await modal.getByLabel("Confirm password").fill("different-password");
    await modal.getByRole("button", { name: "Create Patient", exact: true }).click();
    await expect(modal.getByRole("alert")).toContainText("The passwords do not match");
    await modal.getByLabel("Confirm password").fill(patientPassword);
    await modal.getByRole("button", { name: "Create Patient", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "The patient account was created." })).toBeVisible();
    await page.getByPlaceholder("Search name or National ID...").fill(arabicId);
    await expect(page.getByRole("row").filter({ hasText: "مريض الاختبار" })).toBeVisible();
    await page.getByRole("button", { name: "Create a patient account" }).click();
    await modal.getByLabel("Full Name (Arabic)").fill("حساب مكرر");
    await modal.getByLabel("National ID (14 Digits)", { exact: true }).fill(patientId);
    await modal.getByLabel("Phone Number").fill("01012345678");
    await modal.getByLabel("Separate password").fill(patientPassword);
    await modal.getByLabel("Confirm password").fill(patientPassword);
    await modal.getByRole("button", { name: "Create Patient", exact: true }).click();
    await expect(modal.getByRole("alert")).toContainText("An account already uses this National ID");
    await modal.getByRole("button", { name: "Cancel", exact: true }).click();

    await patientPage.goto("/ar/portal");
    await expect(patientPage).toHaveURL(/\/ar\/login\?redirect=/);
    await patientPage.locator("[name=nationalId]").fill(arabicId);
    await patientPage.locator("[name=password]").fill("wrong-password");
    await patientPage.getByRole("button", { name: "إظهار", exact: true }).click();
    await expect(patientPage.locator("[name=password]")).toHaveAttribute("type", "text");
    await patientPage.getByRole("button", { name: "إخفاء", exact: true }).click();
    await expect(patientPage.locator("[name=password]")).toHaveAttribute("type", "password");
    await patientPage.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await expect(patientPage.getByRole("main").getByRole("alert")).toContainText("تعذر تسجيل الدخول");
    await patientPage.locator("[name=password]").fill(patientPassword);
    await patientPage.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await expect(patientPage).toHaveURL(/\/ar\/portal$/);
    await expect(patientPage.getByRole("heading", { name: "سجل المريض", exact: true })).toBeVisible();
    await expect(patientPage.getByRole("button", { name: "رفع مستند جديد", exact: true })).toBeVisible();
    await patientPage.goto("/ar/admin");
    await expect(patientPage).toHaveURL(/\/ar\/portal$/);
  } finally {
    await context.close();
    await db.provider.deleteMany({ where: { nameAr: clinicName } });
    await db.user.deleteMany({ where: { nationalId: { in: [adminId, patientId] } } });
    await db.$disconnect();
  }
});

test("administrator sign-in requires MFA and each code is accepted once", async ({ page, browser }) => {
  const db = new PrismaClient({ datasourceUrl: dbUrl });
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const second = await other.newPage();
  const nationalId = String(randomInt(10 ** 13, 10 ** 14));
  const password = randomBytes(18).toString("base64url");
  const passwordHash = await bcrypt.hash(password, 10);
  const secret = randomBytes(20);
  const admin = await db.user.create({
    data: { nationalId, passwordHash, membershipNo: nationalId, role: "ADMIN", fullNameAr: "اختبار", phone: "000" },
  });
  async function submit(target: Page, code?: string) {
    await target.goto("/en/login?account=ADMIN", { waitUntil: "networkidle" });
    await target.getByLabel("National ID (14 digits)").fill(nationalId);
    await target.getByLabel("Password", { exact: true }).fill(password);
    if (code) {
      await target.getByLabel("Six-digit authenticator code").fill(code);
    }
    await target.getByRole("button", { name: "Sign In", exact: true }).click();
  }
  try {
    await submit(page);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not sign in");
    expect((await page.context().cookies()).some(({ name }) => name === "fh_session")).toBe(false);
    await db.user.update({ where: { id: admin.id }, data: { adminMfaSecret: encryptAdminSecret(secret, admin.id) } });
    await submit(page);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not sign in");
    const step = Math.floor(Date.now() / 30_000);
    const code = authenticatorCode(secret, step);
    await submit(page, code);
    await expect(page).toHaveURL(/\/en\/admin$/);
    await submit(second, code);
    await expect(second.getByRole("main").getByRole("alert")).toContainText("Could not sign in");
    await second.goto("/en/admin");
    await expect(second).toHaveURL(/\/en\/login/);
    await db.user.update({
      where: { id: admin.id },
      data: { adminMfaSecret: encryptAdminSecret(randomBytes(20), admin.id), sessionVersion: { increment: 1 } },
    });
    await page.goto("/en/admin");
    await expect(page).toHaveURL(/\/en\/login/);
  } finally {
    await other.close();
    await db.user.delete({ where: { id: admin.id } });
    await db.$disconnect();
  }
});

test("unpublished listings stay hidden in both locales", async ({ page }) => {
  const db = new PrismaClient({ datasourceUrl: dbUrl });
  const slug = `unpublished-${randomBytes(8).toString("hex")}`;
  const title = "Unpublished fixture";
  const fields = {
    slug, nameAr: title, nameEn: title, cityAr: title, cityEn: title, addressAr: title,
    addressEn: title, bioAr: title, bioEn: title, phone: "000", whatsapp: "000", isActive: false,
  };
  try {
    const category = await db.category.findFirstOrThrow();
    await db.provider.create({ data: {
      ...fields, categoryId: category.id, specialtyTitleAr: title, specialtyTitleEn: title,
      discountPercent: 0, servicesJson: [],
    } });
    await db.medicalCompany.create({ data: {
      ...fields, type: "MEDICAL_EQUIPMENT", typeNameAr: title, typeNameEn: title,
    } });
    for (const locale of ["ar", "en"]) {
      for (const type of ["providers", "companies"]) {
        expect((await page.goto(`/${locale}/${type}/${slug}`))?.status()).toBe(404);
        await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
      }
    }
    await db.provider.update({ where: { slug }, data: { isActive: true } });
    await db.medicalCompany.update({ where: { slug }, data: { isActive: true } });
    for (const type of ["providers", "companies"]) {
      expect((await page.goto(`/en/${type}/${slug}`))?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
    }
  } finally {
    await db.provider.deleteMany({ where: { slug } });
    await db.medicalCompany.deleteMany({ where: { slug } });
    await db.$disconnect();
  }
});

test("patient records validate uploads, enforce ownership, and revoke previous sessions", async ({ page, browser }) => {
  const db = new PrismaClient({ datasourceUrl: dbUrl });
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const second = await other.newPage();
  page.setDefaultTimeout(10_000);
  second.setDefaultTimeout(10_000);
  const portalUrl = new URL("/en/portal", test.info().project.use.baseURL).href;
  const initialPassword = randomBytes(18).toString("base64url");
  const passwordHash = await bcrypt.hash(initialPassword, 10);
  const patientIds: string[] = [];
  try {
    for (let i = 0; i < 2; i++) {
      const nationalId = String(randomInt(10 ** 13, 10 ** 14));
      const patient = await db.user.create({
        data: { nationalId, membershipNo: `test-${nationalId}`, passwordHash, fullNameAr: "حساب تجريبي", phone: "000" },
      });
      patientIds.push(patient.id);
    }
    const [owner, visitor] = await Promise.all(patientIds.map((id) => db.user.findUniqueOrThrow({ where: { id } })));
    if (!owner || !visitor) throw new Error("Expected two synthetic patients");
    await signIn(page, owner.nationalId, initialPassword);
    await second.goto(portalUrl);
    await signIn(second, visitor.nationalId, initialPassword);
    await page.getByRole("button", { name: "Upload Document", exact: true }).click();
    await page.locator("[name=title]").fill("Synthetic report");
    await page.locator("[name=file]").setInputFiles({
      name: "report.pdf", mimeType: "application/pdf", buffer: Buffer.from("invalid PDF"),
    });
    const upload = page.locator('main form').filter({ has: page.locator('[name="file"]') });
    await upload.locator("button[type=submit]").click();
    await expect(page.getByText("The file contents do not match its format.")).toBeVisible();
    for (const [marker, message] of [
      ["INFECTED", "The file did not pass the security scan."],
      ["UNAVAILABLE", "File scanning is unavailable. Try again later."],
    ] as const) {
      await page.locator("[name=file]").setInputFiles({
        name: "test.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7\nFH-SCANNER-TEST-${marker}\n%%EOF`),
      });
      await upload.locator("button[type=submit]").click();
      await expect(page.getByText(message)).toBeVisible();
      expect(await db.patientDocument.count({ where: { userId: owner.id } })).toBe(0);
    }
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aGU0AAAAASUVORK5CYII=", "base64");
    await page.locator("[name=file]").setInputFiles({ name: "report.png", mimeType: "image/png", buffer: png });
    await upload.locator("button[type=submit]").click();
    const download = page.getByTitle("Download", { exact: true });
    await expect(download).toBeVisible();
    const href = (await download.getAttribute("href"))!;
    const received = await page.request.get(href);
    expect(received.status()).toBe(200);
    expect((await received.body()).equals(png)).toBe(true);
    expect(received.headers()["cache-control"]).toContain("no-store");
    expect((await second.request.get(new URL(href, portalUrl).href)).status()).toBe(404);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByTitle("Delete", { exact: true }).click();
    await expect(download).toHaveCount(0);
    expect((await page.request.get(href)).status()).toBe(404);
    const legacy = await db.patientDocument.create({ data: {
      userId: owner.id, title: "Legacy unscanned fixture", category: "lab", fileType: "IMAGE", fileName: "legacy.png",
      fileSize: png.length, fileUrl: `data:image/png;base64,${png.toString("base64")}`,
    } });
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("Preview and download are unavailable until this file passes a security scan.")).toBeVisible();
    expect((await page.request.get(`/api/patient-documents/${legacy.id}?preview=1`)).status()).toBe(404);

    const formerCookie = await page.context().cookies();
    await db.user.update({ where: { id: owner.id }, data: { isActive: false, sessionVersion: { increment: 1 } } });
    await page.goto("/en/portal");
    await expect(page).toHaveURL(/\/en\/login/);
    await db.user.update({ where: { id: owner.id }, data: { isActive: true, sessionVersion: { increment: 1 } } });
    await page.context().addCookies(formerCookie);
    await page.goto("/en/portal");
    await expect(page).toHaveURL(/\/en\/login/);
    await signIn(page, owner.nationalId, initialPassword);
    const currentCookie = await page.context().cookies();
    await page.getByText("Account security", { exact: true }).click();
    await page.getByRole("combobox", { name: "Action", exact: true }).selectOption("revoke");
    await page.getByLabel("Current password").fill(initialPassword);
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/login$/);
    await page.context().addCookies(currentCookie);
    await page.goto("/en/portal");
    await expect(page).toHaveURL(/\/en\/login/);

    const code = randomBytes(24).toString("base64url");
    const account = await db.user.findUniqueOrThrow({ where: { id: owner.id } });
    await db.passwordRecovery.create({ data: {
      userId: owner.id, sessionVersion: account.sessionVersion, expiresAt: new Date(Date.now() + 60_000),
      codeHash: createHash("sha256").update(code).digest("hex"),
    } });
    const newPassword = randomBytes(18).toString("base64url");
    async function resetPassword() {
      await page.goto("/en/recover");
      await page.getByLabel("Recovery code from support").fill(code);
      await page.getByLabel("New password", { exact: true }).fill(newPassword);
      await page.getByLabel("Confirm new password", { exact: true }).fill(newPassword);
      await page.getByRole("button", { name: "Set new password" }).click();
    }
    await resetPassword();
    await expect(page).toHaveURL(/\/en\/login$/);
    await resetPassword();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("The recovery code is invalid or expired.");
    await signIn(page, owner.nationalId, newPassword);
    await page.getByText("Account security", { exact: true }).click();
    await page.getByRole("combobox", { name: "Action", exact: true }).selectOption("close");
    await page.getByLabel("Current password").fill(newPassword);
    await page.getByRole("checkbox", { name: /I confirm deletion/ }).check();
    await page.getByRole("button", { name: "Permanently delete account" }).click();
    await expect(page).toHaveURL(/\/en\/login$/);
    expect(await db.user.findUnique({ where: { id: owner.id } })).toBeNull();
  } finally {
    await other.close();
    await db.accountEvent.deleteMany({ where: { subjectId: { in: patientIds } } });
    await db.user.deleteMany({ where: { id: { in: patientIds } } });
    await db.$disconnect();
  }
});
