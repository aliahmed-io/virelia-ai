"use server";

import { getCurrentUser } from "@/lib/auth";
import {
  upsertProvider,
  getProviders,
  deleteProvider,
  createPatientUser,
  toggleUserActive,
  toggleProviderActive,
  createCategory,
  addFamilyMember,
  deleteFamilyMember,
  togglePatientDeceased,
  deletePatientUser,
  createMedicalCompany,
  toggleMedicalCompanyActive,
  deleteMedicalCompany,
} from "@/lib/data";
import type { CompanyType } from "@/lib/mock-data";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { normalizeDigits, normalizeNationalId } from "@/lib/national-id";
import { normalizeProviderWhatsApp } from "@/lib/provider-contact";

export interface AdminActionResult {
  error?: string;
  success?: boolean;
}

/**
 * Upsert Provider (Admin only)
 */
export async function saveProviderAction(
  locale: string,
  prevState: AdminActionResult | null,
  formData: FormData
): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  const id = formData.get("id") as string | null;
  const nameAr = String(formData.get("nameAr") ?? "").trim();
  const nameEn = String(formData.get("nameEn") ?? "").trim() || nameAr;
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const phone = normalizeDigits(String(formData.get("phone") ?? "").trim());
  const whatsappInput = String(formData.get("whatsapp") ?? "").trim();
  const manualSlug = String(formData.get("slug") ?? "").trim();

  if (!nameAr || !categoryId || !phone || !whatsappInput) {
    return {
      error:
        locale === "ar"
          ? "أدخل الاسم بالعربية، والتخصص، ورقمي الهاتف وواتساب."
          : "Enter the Arabic name, category, phone and WhatsApp number.",
    };
  }

  try {
    const existing = id ? (await getProviders({ onlyActive: false })).find((provider) => provider.id === id) : undefined;
    if (id && !existing) {
      return { error: locale === "ar" ? "لم يعد هذا الإدراج موجودًا." : "This listing no longer exists." };
    }
    const suppliedSlug = manualSlug.toLowerCase();
    if (manualSlug && manualSlug !== existing?.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(suppliedSlug)) {
      return { error: locale === "ar" ? "استخدم حروفًا إنجليزية وأرقامًا وشرطات في رابط الإدراج." : "Use English letters, digits and hyphens in the listing URL." };
    }
    const slugPrefix = nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "");
    const slug = manualSlug === existing?.slug ? existing.slug
      : suppliedSlug || existing?.slug || `${slugPrefix || "provider"}-${randomUUID()}`;
    const whatsapp = normalizeProviderWhatsApp(whatsappInput);
    if (whatsappInput !== existing?.whatsapp && !/^[1-9]\d{6,14}$/.test(whatsapp)) {
      return { error: locale === "ar" ? "أدخل رقم واتساب مصريًا أو رقمًا دوليًا يبدأ بمفتاح الدولة." : "Enter an Egyptian mobile number or a WhatsApp number with the country code." };
    }

    await upsertProvider({
      ...existing,
      id: id || undefined,
      slug,
      categoryId,
      nameAr,
      nameEn,
      specialtyTitleAr: existing?.specialtyTitleAr === existing?.nameAr ? nameAr : existing?.specialtyTitleAr,
      specialtyTitleEn: existing?.specialtyTitleEn === existing?.nameEn ? nameEn : existing?.specialtyTitleEn,
      discountPercent: existing?.discountPercent ?? 0,
      cityAr: String(formData.get("cityAr") ?? "").trim() || "القاهرة",
      cityEn: String(formData.get("cityEn") ?? "").trim() || "Cairo",
      addressAr: String(formData.get("addressAr") ?? "").trim(),
      addressEn: String(formData.get("addressEn") ?? existing?.addressEn ?? "").trim(),
      phone,
      whatsapp: whatsappInput === existing?.whatsapp ? whatsappInput : whatsapp,
    });

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/directory`);
    revalidatePath(`/${locale}`);

    return { success: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: locale === "ar" ? "رابط الإدراج مستخدم بالفعل. غيّره أو اتركه فارغًا." : "This listing URL is already in use. Change it or leave it blank." };
    }
    return { error: locale === "ar" ? "تعذر حفظ الإدراج. تحقق من التخصص وحاول مرة أخرى." : "Could not save the listing. Check the category and try again." };
  }
}

/**
 * Delete Provider (Admin only)
 */
export async function deleteProviderAction(locale: string, providerId: string): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    if (!(await deleteProvider(providerId))) throw new Error("Provider not found");
    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/directory`);
    return { success: true };
  } catch {
    return { error: "Failed to delete provider" };
  }
}

/**
 * Toggle Provider Active Status (Admin only)
 */
export async function toggleProviderStatusAction(locale: string, providerId: string): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    await toggleProviderActive(providerId);
    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/directory`);
    return { success: true };
  } catch {
    return { error: "Failed to toggle provider status" };
  }
}

/**
 * Register New Patient (Admin only)
 */
export async function registerPatientAction(
  locale: string,
  prevState: AdminActionResult | null,
  formData: FormData
): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  const fullNameAr = (formData.get("fullNameAr") as string)?.trim();
  const fullNameEn = (formData.get("fullNameEn") as string)?.trim() || undefined;
  const nationalId = normalizeNationalId(String(formData.get("nationalId") ?? ""));
  const phone = (formData.get("phone") as string)?.trim();
  const passwordPlain = formData.get("password");

  if (!fullNameAr || !nationalId || !phone) {
    return {
      error:
        locale === "ar"
          ? "يرجى إدخال الاسم، الرقم القومي ورقم الهاتف"
          : "Please fill full name, national ID and phone",
    };
  }

  if (nationalId.length !== 14 || !/^\d+$/.test(nationalId)) {
    return {
      error:
        locale === "ar"
          ? "يجب أن يتكون الرقم القومي من 14 رقماً"
          : "National ID must be exactly 14 digits",
    };
  }

  if (typeof passwordPlain !== "string" || passwordPlain.trim() !== passwordPlain ||
      passwordPlain.length < 8 || Buffer.byteLength(passwordPlain) > 72 || normalizeNationalId(passwordPlain) === nationalId) {
    return { error: locale === "ar" ? "اختر كلمة مرور مستقلة من ٨ أحرف على الأقل." : "Choose a separate password with at least 8 characters." };
  }
  if (passwordPlain !== formData.get("confirmPassword")) {
    return { error: locale === "ar" ? "كلمتا المرور غير متطابقتين. أعد كتابة كلمة المرور في حقل التأكيد." : "The passwords do not match. Re-enter the password in the confirmation field." };
  }

  try {
    const passwordHash = await bcrypt.hash(passwordPlain, 10);
    await createPatientUser({
      nationalId,
      passwordHash,
      fullNameAr,
      fullNameEn,
      phone,
    });

    revalidatePath(`/${locale}/admin`);
    return { success: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
        Array.isArray(error.meta?.target) && error.meta.target.includes("nationalId")) {
      return { error: locale === "ar" ? "يوجد حساب بهذا الرقم القومي. ابحث عنه في حسابات المرضى." : "An account already uses this National ID. Look it up under Patient accounts." };
    }
    return { error: locale === "ar" ? "تعذر حفظ حساب المريض. حاول مرة أخرى." : "Could not save the patient account. Try again." };
  }
}

/**
 * Toggle User / Card Active Status (Admin only)
 */
export async function toggleUserStatusAction(locale: string, userId: string): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    if (!(await toggleUserActive(userId, user.userId))) return { error: locale === "ar" ? "تعذر تغيير حالة الحساب" : "Could not change account status" };
    revalidatePath(`/${locale}/admin`);
    return { success: true };
  } catch {
    return { error: "Failed to toggle user status" };
  }
}

/**
 * Create New Category or Doctor Sub-Specialty (Admin only)
 */
export async function createCategoryAction(
  locale: string,
  prevState: AdminActionResult | null,
  formData: FormData
): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  const nameAr = (formData.get("nameAr") as string)?.trim();
  const nameEn = (formData.get("nameEn") as string)?.trim();
  const slug = (formData.get("slug") as string)?.trim() || nameEn.toLowerCase().replace(/\s+/g, "-");
  const iconName = (formData.get("iconName") as string)?.trim() || "Activity";
  const parentId = (formData.get("parentId") as string)?.trim() || null;

  if (!nameAr || !nameEn || !slug) {
    return {
      error:
        locale === "ar"
          ? "يرجى استيفاء الاسم بالعربية والإنجليزية والرابط"
          : "Please provide Arabic name, English name and slug",
    };
  }

  try {
    await createCategory({
      nameAr,
      nameEn,
      slug,
      iconName,
      parentId: parentId === "none" ? null : parentId,
    });

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/directory`);
    revalidatePath(`/${locale}`);
    return { success: true };
  } catch {
    return { error: "Failed to create category" };
  }
}

/**
 * Admin add family member to any patient
 */
export async function adminAddFamilyMemberAction(
  locale: string,
  parentUserId: string,
  formData: FormData
): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  const fullNameAr = (formData.get("fullNameAr") as string)?.trim();
  const nationalId = (formData.get("nationalId") as string)?.trim();
  const relationAr = (formData.get("relationAr") as string)?.trim();

  if (!fullNameAr || !nationalId || !relationAr) {
    return { error: "Missing required fields" };
  }

  const relationMap: Record<string, string> = {
    زوجة: "Spouse",
    زوج: "Spouse",
    ابن: "Son",
    ابنة: "Daughter",
    أب: "Father",
    أم: "Mother",
  };
  const relationEn = relationMap[relationAr] ?? "Dependent";

  try {
    await addFamilyMember({
      parentUserId,
      fullNameAr,
      fullNameEn: fullNameAr,
      nationalId,
      relationAr,
      relationEn,
    });

    revalidatePath(`/${locale}/admin`);
    return { success: true };
  } catch {
    return { error: "Failed to add family member" };
  }
}

/**
 * Admin remove family member
 */
export async function adminDeleteFamilyMemberAction(locale: string, memberId: string): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    if (!(await deleteFamilyMember(memberId))) throw new Error("Family member not found");
    revalidatePath(`/${locale}/admin`);
    return { success: true };
  } catch {
    return { error: "Failed to delete family member" };
  }
}

/**
 * Toggle patient deceased status (Admin only)
 */
export async function togglePatientDeceasedAction(locale: string, userId: string): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    if (!(await togglePatientDeceased(userId, user.userId))) return { error: locale === "ar" ? "تعذر تحديث حالة المريض" : "Could not update patient status" };
    revalidatePath(`/${locale}/admin`);
    return { success: true };
  } catch {
    return { error: "Failed to toggle deceased status" };
  }
}

/**
 * Delete patient user permanently (Admin only)
 */
export async function deletePatientAction(locale: string, userId: string): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    if (!(await deletePatientUser(userId, user.userId))) return { error: locale === "ar" ? "سجّل حالة الوفاة قبل حذف سجل المريض" : "Mark the patient deceased before deleting the record" };
    revalidatePath(`/${locale}/admin`);
    return { success: true };
  } catch {
    return { error: "Failed to delete patient" };
  }
}

/**
 * Save / Create Medical Company (Admin only)
 */
export async function saveMedicalCompanyAction(
  locale: string,
  prevState: AdminActionResult | null,
  formData: FormData
): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  const nameAr = (formData.get("nameAr") as string)?.trim();
  const nameEn = (formData.get("nameEn") as string)?.trim();
  const slug = (formData.get("slug") as string)?.trim() || nameEn.toLowerCase().replace(/\s+/g, "-");
  const type = (formData.get("type") as string) as CompanyType;
  const phone = (formData.get("phone") as string)?.trim() || "";
  const whatsapp = (formData.get("whatsapp") as string)?.trim() || "";
  const cityAr = (formData.get("cityAr") as string)?.trim() || "القاهرة";
  const cityEn = (formData.get("cityEn") as string)?.trim() || "Cairo";
  const addressAr = (formData.get("addressAr") as string)?.trim() || "";
  const addressEn = (formData.get("addressEn") as string)?.trim() || "";
  const bioAr = (formData.get("bioAr") as string)?.trim() || "";
  const bioEn = (formData.get("bioEn") as string)?.trim() || "";
  const maxInstallmentMonths = parseInt(formData.get("maxInstallmentMonths") as string, 10) || 24;

  if (!nameAr || !nameEn || !type || !whatsapp) {
    return {
      error:
        locale === "ar"
          ? "يرجى استيفاء الحقول الأساسية (اسم الشركة، النوع، ورقم الواتساب)"
          : "Please fill required company fields (Name, Type, WhatsApp)",
    };
  }

  try {
    await createMedicalCompany({
      nameAr,
      nameEn,
      slug,
      type,
      phone,
      whatsapp,
      cityAr,
      cityEn,
      addressAr,
      addressEn,
      bioAr,
      bioEn,
      maxInstallmentMonths,
    });

    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/companies`);
    return { success: true };
  } catch {
    return { error: "Failed to create medical company" };
  }
}

/**
 * Toggle Medical Company Active Status (Admin only)
 */
export async function toggleMedicalCompanyStatusAction(
  locale: string,
  companyId: string
): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    await toggleMedicalCompanyActive(companyId);
    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/companies`);
    return { success: true };
  } catch {
    return { error: "Failed to toggle company status" };
  }
}

/**
 * Delete Medical Company (Admin only)
 */
export async function deleteMedicalCompanyAction(
  locale: string,
  companyId: string
): Promise<AdminActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "Unauthorized" };
  }

  try {
    await deleteMedicalCompany(companyId);
    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/companies`);
    return { success: true };
  } catch {
    return { error: "Failed to delete company" };
  }
}

